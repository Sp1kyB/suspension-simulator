/**
 * Terrain floor for the Full Bike view (M6-07, full-bike-rider-terrain.md §6).
 * Drawn from sampleTerrainInto, the same filtered profile the solver and the graph use, in true
 * metres. The strip for the whole course is built once per trail, speed and wheel setup; playback
 * only slides it (zero React commits, zero per-frame allocations).
 *
 * Two looks: the plain floor with a mesh grid (cross lines plus longitudinal lines that follow the
 * profile), or, with "Realistic ground", a procedural dirt trail without the grid.
 */

import { useEffect, useImperativeHandle, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { TRAIL_SCENARIOS } from '../data/models';
import { getFrameGeometry } from '../physics/constants/frameGeometry';
import { sampleTerrainInto } from '../physics/tracks/scenarios';
import type { ActiveTrailContext } from '../telemetry/playbackController';
import type { WheelSetupId } from '../types/contracts';
import { createGroundTexture, GROUND_TILE_M } from './groundTexture';

const BEHIND_M = 5;
const AHEAD_M = 8;
const HALF_WIDTH_M = 4;
/** Sampling step of the profile. */
const STEP_M = 0.002;
/** Samples this close to a straight line are not given their own slice of the drawn mesh. */
const TOLERANCE_M = 0.0004;
const MAX_SLICE_M = 0.5;
/**
 * Side of the square grid cells [m], by rider speed. A 60 Hz display shows the ground moving
 * speed / 60 per frame; past half a cell the cross lines seem to jump back and forth, so this keeps
 * each step within a quarter of a cell.
 */
function cellSizeFor(speed_mps: number): number {
  return speed_mps <= 3.75 ? 0.25 : speed_mps <= 7.5 ? 0.5 : 1;
}
/** Keeps grid lines clear of the surface they lie on [m]. */
const LINE_LIFT_M = 0.002;
const CAMERA_AVERAGE_M = 2;
/** Only this stretch around the bike is drawn: the whole course is far more than the view holds. */
const DRAWN_BEHIND_M = 5;
const DRAWN_AHEAD_M = 9;

export function getFrontAxleX_m(wheelSetup: WheelSetupId): number {
  const geom = getFrameGeometry(wheelSetup);
  return (geom.pAxle0.x + geom.wheelbase_mm) / 1000;
}

export interface TerrainFloorHandle {
  readonly group: THREE.Group;
  readonly surface: THREE.Mesh;
  readonly crossLines: THREE.LineSegments;
  readonly laneLines: THREE.LineSegments;
  /** Swap the gridded floor for the textured dirt trail, or back. */
  setRealistic(realistic: boolean): void;
  /**
   * Show the terrain under the bike at playhead `time_s`, or hide it when there is none.
   * Returns the height the camera should follow [m] (0 when hidden).
   */
  update(context: ActiveTrailContext | null, time_s: number): number;
  dispose(): void;
}

/**
 * Indices of the samples to draw, so that straight segments between them stay within TOLERANCE_M of
 * the profile. Thousands of 5 mm slivers cost several times the frame time in software WebGL.
 */
function simplifyProfile(heights: Float64Array): number[] {
  const kept = [0];
  let anchor = 0;
  let low = -Infinity;
  let high = Infinity;
  for (let i = 1; i < heights.length; i++) {
    let run = (i - anchor) * STEP_M;
    const slope = (heights[i]! - heights[anchor]!) / run;
    if (slope < low || slope > high || run > MAX_SLICE_M) {
      anchor = i - 1;
      kept.push(anchor);
      run = STEP_M;
      low = -Infinity;
      high = Infinity;
    }
    const rise = heights[i]! - heights[anchor]!;
    low = Math.max(low, (rise - TOLERANCE_M) / run);
    high = Math.min(high, (rise + TOLERANCE_M) / run);
  }
  kept.push(heights.length - 1);
  return kept;
}

export function createTerrainFloor(): TerrainFloorHandle {
  // Lambert: the floor fills much of the view, and software WebGL pays for every pixel
  // Offset backwards so the grid lines do not flicker into the surface at the camera's low angle
  const surfaceMaterial = new THREE.MeshLambertMaterial({
    color: '#22303f',
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const crossMaterial = new THREE.LineBasicMaterial({ color: '#5f86ad' });
  const laneMaterial = new THREE.LineBasicMaterial({ color: '#8fbbe6' });
  /** Made on first use: most sessions never switch it on. */
  let groundMaterial: THREE.MeshLambertMaterial | null = null;
  const surface = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial);
  surface.name = 'terrain-surface';
  const crossLines = new THREE.LineSegments(new THREE.BufferGeometry(), crossMaterial);
  crossLines.name = 'terrain-cross-lines';
  const laneLines = new THREE.LineSegments(new THREE.BufferGeometry(), laneMaterial);
  laneLines.name = 'terrain-lane-lines';
  const group = new THREE.Group();
  group.name = 'terrain-floor';
  group.visible = false;
  group.add(surface, crossLines, laneLines);

  let key = '';
  let cell_m = cellSizeFor(0);
  /** Longitudinal grid lines, both edges and the wheel track included. */
  let lanes = 0;
  /** A cross line is drawn lane by lane: software WebGL drops a whole line that passes behind the camera. */
  let crossVertices = 0;
  /** Distance along the course of each drawn slice. */
  let sliceX = new Float64Array(2);
  /** Running sum of the profile heights, for the camera's moving average. */
  let sums = new Float64Array(1);

  const build = ({ trail, wheelSetup }: ActiveTrailContext) => {
    const { scenarioId, riderSpeed_mps: v } = trail;
    const length_m = v * TRAIL_SCENARIOS[scenarioId].duration_s;
    const count = Math.ceil((BEHIND_M + length_m + AHEAD_M) / STEP_M) + 1;
    const frontX_m = getFrontAxleX_m(wheelSetup);
    cell_m = cellSizeFor(v);
    const lineEvery = Math.round(cell_m / STEP_M);
    lanes = (2 * HALF_WIDTH_M) / cell_m + 1;
    crossVertices = (lanes - 1) * 2;

    const heights = new Float64Array(count);
    const sample = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
    sums = new Float64Array(count + 1);
    for (let i = 0; i < count; i++) {
      const d_m = -BEHIND_M + i * STEP_M;
      sampleTerrainInto(scenarioId, d_m / v, v, 'front', wheelSetup, sample);
      heights[i] = sample.elevation_m;
      sums[i + 1] = sums[i]! + sample.elevation_m;
    }

    const kept = simplifyProfile(heights);
    const positions = new Float32Array(kept.length * 6);
    const uvs = new Float32Array(kept.length * 4);
    const indices = new Uint32Array((kept.length - 1) * 6);
    const lanePositions = new Float32Array(kept.length * lanes * 3);
    const laneIndices = new Uint32Array((kept.length - 1) * lanes * 2);
    sliceX = new Float64Array(kept.length);
    kept.forEach((i, j) => {
      const x = frontX_m - BEHIND_M + i * STEP_M;
      const y = heights[i]!;
      sliceX[j] = x - frontX_m;
      positions.set([x, y, -HALF_WIDTH_M, x, y, HALF_WIDTH_M], j * 6);
      const u = (i * STEP_M) / GROUND_TILE_M;
      uvs.set([u, 0, u, 1], j * 4);
      for (let k = 0; k < lanes; k++) {
        lanePositions.set([x, y + LINE_LIFT_M, -HALF_WIDTH_M + k * cell_m], (j * lanes + k) * 3);
      }
      if (j < kept.length - 1) {
        const a = j * 2;
        // Wound to face up
        indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], j * 6);
        for (let k = 0; k < lanes; k++) {
          const b = j * lanes + k;
          laneIndices.set([b, b + lanes], (j * lanes + k) * 2);
        }
      }
    });
    const linePositions: number[] = [];
    for (let i = 0; i < count; i += lineEvery) {
      const x = frontX_m - BEHIND_M + i * STEP_M;
      const y = heights[i]! + LINE_LIFT_M;
      for (let k = 0; k < lanes - 1; k++) {
        const z = -HALF_WIDTH_M + k * cell_m;
        linePositions.push(x, y, z, x, y, z + cell_m);
      }
    }

    surface.geometry.dispose();
    surface.geometry = new THREE.BufferGeometry();
    surface.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    surface.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    surface.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    surface.geometry.computeVertexNormals();
    crossLines.geometry.dispose();
    crossLines.geometry = new THREE.BufferGeometry();
    crossLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    laneLines.geometry.dispose();
    laneLines.geometry = new THREE.BufferGeometry();
    laneLines.geometry.setAttribute('position', new THREE.BufferAttribute(lanePositions, 3));
    laneLines.geometry.setIndex(new THREE.BufferAttribute(laneIndices, 1));
  };

  /** Mean height over d ± 2 m: a function of time only, so scrubbing and playback match. */
  const averageHeight = (d_m: number): number => {
    const count = sums.length - 1;
    const at = (d: number) =>
      Math.max(0, Math.min(count, (d + BEHIND_M) / STEP_M + 0.5));
    const sumTo = (index: number) => {
      const i = Math.min(count - 1, Math.floor(index));
      return sums[i]! + (sums[i + 1]! - sums[i]!) * (index - i);
    };
    const from = at(d_m - CAMERA_AVERAGE_M);
    const to = at(d_m + CAMERA_AVERAGE_M);
    return (sumTo(to) - sumTo(from)) / (to - from);
  };

  /** First slice reaching past distance d. */
  const sliceAt = (d_m: number) => {
    let lo = 0;
    let hi = sliceX.length - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sliceX[mid + 1]! < d_m) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const drawAround = (d_m: number) => {
    const first = sliceAt(d_m - DRAWN_BEHIND_M);
    const last = sliceAt(d_m + DRAWN_AHEAD_M);
    surface.geometry.setDrawRange(first * 6, (last - first + 1) * 6);
    const lineAt = (d: number) =>
      Math.max(0, Math.round((d + BEHIND_M) / cell_m));
    const firstLine = lineAt(d_m - DRAWN_BEHIND_M);
    laneLines.geometry.setDrawRange(first * lanes * 2, (last - first + 1) * lanes * 2);
    crossLines.geometry.setDrawRange(
      firstLine * crossVertices,
      (lineAt(d_m + DRAWN_AHEAD_M) - firstLine) * crossVertices,
    );
  };

  return {
    group,
    surface,
    crossLines,
    laneLines,
    setRealistic(realistic) {
      if (realistic && !groundMaterial) {
        groundMaterial = new THREE.MeshLambertMaterial({
          map: createGroundTexture(2 * HALF_WIDTH_M),
        });
      }
      surface.material = realistic ? groundMaterial! : surfaceMaterial;
      crossLines.visible = !realistic;
      laneLines.visible = !realistic;
    },
    update(context, time_s) {
      group.visible = context !== null;
      if (!context) {
        return 0;
      }
      const { trail, wheelSetup } = context;
      const nextKey = `${trail.scenarioId}|${trail.riderSpeed_mps}|${wheelSetup}`;
      if (nextKey !== key) {
        key = nextKey;
        build(context);
      }
      const d_m = trail.riderSpeed_mps * time_s;
      group.position.x = -d_m;
      drawAround(d_m);
      return averageHeight(d_m);
    },
    dispose() {
      surface.geometry.dispose();
      crossLines.geometry.dispose();
      laneLines.geometry.dispose();
      surfaceMaterial.dispose();
      crossMaterial.dispose();
      laneMaterial.dispose();
      groundMaterial?.map?.dispose();
      groundMaterial?.dispose();
    },
  };
}

export function TerrainFloor({
  ref,
  realistic = false,
}: {
  readonly ref: Ref<TerrainFloorHandle>;
  readonly realistic?: boolean;
}) {
  const floor = useMemo(createTerrainFloor, []);
  useImperativeHandle(ref, () => floor, [floor]);
  useEffect(() => floor.setRealistic(realistic), [floor, realistic]);
  useEffect(() => () => floor.dispose(), [floor]);
  return <primitive object={floor.group} />;
}
