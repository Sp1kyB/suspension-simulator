/**
 * Terrain floor for the Full Bike view (M6-07, full-bike-rider-terrain.md §6).
 * Drawn from sampleTerrainInto, the same filtered profile the solver and the graph use, in true
 * metres. The strip for the whole course is built once per trail, speed and wheel setup; playback
 * only slides it (zero React commits, zero per-frame allocations).
 *
 * Two looks: the plain floor with a mesh grid (cross lines plus longitudinal lines that follow the
 * profile), or, with "Realistic ground", a procedural dirt trail without the grid.
 *
 * Through a berm the ground is banked under the wheels, and the bike and rider lean to match. This
 * is display only: the wheel line keeps its height, and the cornering load is the solver's own.
 */

import { useEffect, useImperativeHandle, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { TRAIL_SCENARIOS } from '../data/models';
import { getFrameGeometry } from '../physics/constants/frameGeometry';
import { getBermLean_rad, getBermSections_m, sampleTerrainInto } from '../physics/tracks/scenarios';
import type { ActiveTrailContext } from '../telemetry/playbackController';
import type { WheelSetupId } from '../types/contracts';
import { getBermCameraBlend } from './bermCamera';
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

// Cross-section of a banked berm, appearance only [CALIBRATED ESTIMATE]. The wheels run part way up
// a concave face: below them it curves down to flat, above them it carries on straight to a lip
/** Length of the face above the wheel line [m]. */
const BERM_FACE_M = 0.7;
const BERM_LIP_M = 0.1;
/** Plan length of the back of the berm, from the lip down to the ground [m]. */
const BERM_BACK_M = 0.6;
/** Radius of the curve from the wheel line down to the flat inside of the corner [m]. */
const BERM_RADIUS_M = 0.7;
/** The stretch across the trail that needs closely spaced vertices to follow that shape [m]. */
const BANK_FROM_M = -1.4;
const BANK_TO_M = 0.7;
const BANK_COLUMN_M = 0.05;
/** How much lighter the plain floor gets per metre it is banked up, so the berm's face stands out. */
const BANK_SHADE_PER_M = 1.5;
/** Longest slice of a banked stretch [samples]: the angle changes along it, not only the height. */
const BANK_SLICE_STEPS = 50;

/**
 * Height of the banked ground at z, relative to the wheel line, for a bank angle under the wheels.
 * The side away from the default camera (-z) is the one that rises.
 */
export function getBankHeight_m(z_m: number, lean_rad: number): number {
  if (lean_rad === 0) return 0;
  const sin = Math.sin(lean_rad);
  const cos = Math.cos(lean_rad);
  if (z_m > 0) {
    const angle = z_m < BERM_RADIUS_M * sin ? Math.asin(sin - z_m / BERM_RADIUS_M) : 0;
    return -BERM_RADIUS_M * (Math.cos(angle) - cos);
  }
  const lipZ = -BERM_FACE_M * cos;
  const height = BERM_FACE_M * sin;
  if (z_m >= lipZ) return (-z_m * sin) / cos;
  const backZ = lipZ - BERM_LIP_M;
  if (z_m >= backZ) return height;
  return height * Math.max(0, 1 - (backZ - z_m) / BERM_BACK_M);
}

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
  /**
   * Roll the bike (with its rider) about the line through both tyre contacts, to sit square on the
   * bank at playhead `time_s`. Upright off the berms and without a trail. Call after update().
   */
  leanOnBank(bike: THREE.Object3D, time_s: number): void;
  /** How far the camera should be swung behind the bike at playhead `time_s`, 0 to 1. */
  bermCameraBlend(time_s: number): number;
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
    vertexColors: true,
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
  /** Vertices across each slice of the surface: just the two edges unless the course has a berm. */
  let columns = 2;
  /**
   * First vertex of each cross line, and the end of the last. A line is drawn lane by lane (software
   * WebGL drops a whole line that passes behind the camera), and column by column on a bank.
   */
  let crossStart: number[] = [0];
  /** Distance along the course of each drawn slice. */
  let sliceX = new Float64Array(2);
  /** Running sum of the profile heights, for the camera's moving average. */
  let sums = new Float64Array(1);
  /** Ground height under the wheel line, every STEP_M from BEHIND_M before the start. */
  let profile = new Float64Array(2);
  /** The trail the floor was built for, and where its two axles stand. */
  let built: ActiveTrailContext['trail'] | null = null;
  let rearX_m = 0;
  let axleX_m = 0;
  const rollAxis = new THREE.Vector3();

  const heightAt = (d_m: number) => {
    const at = Math.max(0, Math.min(profile.length - 1.001, (d_m + BEHIND_M) / STEP_M));
    const i = Math.floor(at);
    return profile[i]! + (profile[i + 1]! - profile[i]!) * (at - i);
  };

  const build = ({ trail, wheelSetup }: ActiveTrailContext) => {
    const { scenarioId, riderSpeed_mps: v } = trail;
    const length_m = v * TRAIL_SCENARIOS[scenarioId].duration_s;
    const count = Math.ceil((BEHIND_M + length_m + AHEAD_M) / STEP_M) + 1;
    const frontX_m = getFrontAxleX_m(wheelSetup);
    cell_m = cellSizeFor(v);
    const lineEvery = Math.round(cell_m / STEP_M);
    lanes = (2 * HALF_WIDTH_M) / cell_m + 1;

    const heights = new Float64Array(count);
    const sample = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
    sums = new Float64Array(count + 1);
    for (let i = 0; i < count; i++) {
      const d_m = -BEHIND_M + i * STEP_M;
      sampleTerrainInto(scenarioId, d_m / v, v, 'front', wheelSetup, sample);
      heights[i] = sample.elevation_m;
      sums[i + 1] = sums[i]! + sample.elevation_m;
    }

    profile = heights;
    built = trail;
    rearX_m = getFrameGeometry(wheelSetup).pAxle0.x / 1000;
    axleX_m = frontX_m;

    const laneZ = Array.from({ length: lanes }, (_, k) => -HALF_WIDTH_M + k * cell_m);
    const sections = getBermSections_m(scenarioId);
    const banked = sections.length > 0;
    let surfaceZ = [-HALF_WIDTH_M, HALF_WIDTH_M];
    let kept = simplifyProfile(heights);
    if (banked) {
      // In whole millimetres, so a lane and a bank column at the same place become one column
      const across = new Set(laneZ.map((z) => Math.round(z * 1000)));
      for (let z = BANK_FROM_M; z <= BANK_TO_M + 1e-9; z += BANK_COLUMN_M) {
        across.add(Math.round(z * 1000));
      }
      surfaceZ = [...across].sort((a, b) => a - b).map((mm) => mm / 1000);
      // Slices where the angle changes, and under every cross line so that line lies on the surface
      const slices = new Set(kept);
      for (const [start_m, end_m] of sections) {
        const from = Math.round((start_m + BEHIND_M) / STEP_M);
        const to = Math.min(count - 1, Math.round((end_m + BEHIND_M) / STEP_M));
        for (let i = from; i <= to; i += BANK_SLICE_STEPS) slices.add(i);
        for (let i = Math.ceil(from / lineEvery) * lineEvery; i <= to; i += lineEvery) slices.add(i);
        slices.add(to);
      }
      kept = [...slices].sort((a, b) => a - b);
    }
    columns = surfaceZ.length;

    const positions = new Float32Array(kept.length * columns * 3);
    const uvs = new Float32Array(kept.length * columns * 2);
    const shades = new Float32Array(kept.length * columns * 3);
    const indices = new Uint32Array((kept.length - 1) * (columns - 1) * 6);
    const lanePositions = new Float32Array(kept.length * lanes * 3);
    const laneIndices = new Uint32Array((kept.length - 1) * lanes * 2);
    sliceX = new Float64Array(kept.length);
    kept.forEach((i, j) => {
      const x = frontX_m - BEHIND_M + i * STEP_M;
      const y = heights[i]!;
      sliceX[j] = x - frontX_m;
      const lean = getBermLean_rad(scenarioId, x - frontX_m);
      const u = (i * STEP_M) / GROUND_TILE_M;
      for (let k = 0; k < columns; k++) {
        const z = surfaceZ[k]!;
        const bank_m = getBankHeight_m(z, lean);
        positions.set([x, y + bank_m, z], (j * columns + k) * 3);
        const shade = 1 + BANK_SHADE_PER_M * Math.max(0, bank_m);
        shades.set([shade, shade, shade], (j * columns + k) * 3);
        uvs.set([u, (z + HALF_WIDTH_M) / (2 * HALF_WIDTH_M)], (j * columns + k) * 2);
      }
      for (let k = 0; k < lanes; k++) {
        const z = laneZ[k]!;
        lanePositions.set([x, y + getBankHeight_m(z, lean) + LINE_LIFT_M, z], (j * lanes + k) * 3);
      }
      if (j < kept.length - 1) {
        for (let k = 0; k < columns - 1; k++) {
          const a = j * columns + k;
          // Wound to face up
          indices.set(
            [a, a + 1, a + columns, a + columns, a + 1, a + columns + 1],
            (j * (columns - 1) + k) * 6,
          );
        }
        for (let k = 0; k < lanes; k++) {
          const b = j * lanes + k;
          laneIndices.set([b, b + lanes], (j * lanes + k) * 2);
        }
      }
    });
    const linePositions: number[] = [];
    crossStart = [0];
    for (let i = 0; i < count; i += lineEvery) {
      const x = frontX_m - BEHIND_M + i * STEP_M;
      const y = heights[i]! + LINE_LIFT_M;
      const lean = getBermLean_rad(scenarioId, x - frontX_m);
      const across = lean === 0 ? laneZ : surfaceZ;
      for (let k = 0; k < across.length - 1; k++) {
        const a = across[k]!;
        const b = across[k + 1]!;
        linePositions.push(x, y + getBankHeight_m(a, lean), a);
        linePositions.push(x, y + getBankHeight_m(b, lean), b);
      }
      crossStart.push(linePositions.length / 3);
    }

    surface.geometry.dispose();
    surface.geometry = new THREE.BufferGeometry();
    surface.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    surface.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    surface.geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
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
    const perSlice = (columns - 1) * 6;
    surface.geometry.setDrawRange(first * perSlice, (last - first + 1) * perSlice);
    const lineAt = (d: number) =>
      Math.max(0, Math.min(crossStart.length - 1, Math.round((d + BEHIND_M) / cell_m)));
    const firstLine = lineAt(d_m - DRAWN_BEHIND_M);
    laneLines.geometry.setDrawRange(first * lanes * 2, (last - first + 1) * lanes * 2);
    crossLines.geometry.setDrawRange(
      crossStart[firstLine]!,
      crossStart[lineAt(d_m + DRAWN_AHEAD_M)]! - crossStart[firstLine]!,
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
    bermCameraBlend(time_s) {
      if (!built || !group.visible) return 0;
      const middle_m = built.riderSpeed_mps * time_s - (axleX_m - rearX_m) / 2;
      return getBermCameraBlend(built.scenarioId, middle_m);
    },
    leanOnBank(bike, time_s) {
      const d_m = built ? built.riderSpeed_mps * time_s : 0;
      const wheelbase_m = axleX_m - rearX_m;
      // The angle under the middle of the bike; the floor's own angle changes little over a wheelbase
      const lean =
        built && group.visible ? getBermLean_rad(built.scenarioId, d_m - wheelbase_m / 2) : 0;
      if (lean === 0) {
        bike.position.set(0, 0, 0);
        bike.quaternion.identity();
        return;
      }
      const rearY_m = heightAt(d_m - wheelbase_m);
      rollAxis.set(wheelbase_m, heightAt(d_m) - rearY_m, 0).normalize();
      bike.quaternion.setFromAxisAngle(rollAxis, lean);
      // Turn about the rear contact, which leaves both contacts where they were
      bike.position.set(rearX_m, rearY_m, 0).applyQuaternion(bike.quaternion);
      bike.position.set(rearX_m - bike.position.x, rearY_m - bike.position.y, -bike.position.z);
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
