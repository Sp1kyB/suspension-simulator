/**
 * Terrain floor for the Full Bike view (M6-07, full-bike-rider-terrain.md §6).
 * Drawn from sampleTerrainInto, the same filtered profile the solver and the graph use, in true
 * metres. The strip for the whole course is built once per trail, speed and wheel setup; playback
 * only slides it (zero React commits, zero per-frame allocations).
 */

import { useEffect, useImperativeHandle, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { TRAIL_SCENARIOS } from '../data/models';
import { getFrameGeometry } from '../physics/constants/frameGeometry';
import { sampleTerrainInto } from '../physics/tracks/scenarios';
import type { ActiveTrailContext } from '../telemetry/playbackController';
import type { WheelSetupId } from '../types/contracts';

const BEHIND_M = 5;
const AHEAD_M = 8;
const HALF_WIDTH_M = 4;
/** Fine enough that straight segments stay within 1 mm of the filtered profile. */
const STEP_M = 0.005;
const CROSS_LINE_SPACING_M = 0.5;
const CAMERA_AVERAGE_M = 2;

export function getFrontAxleX_m(wheelSetup: WheelSetupId): number {
  const geom = getFrameGeometry(wheelSetup);
  return (geom.pAxle0.x + geom.wheelbase_mm) / 1000;
}

export interface TerrainFloorHandle {
  readonly group: THREE.Group;
  readonly surface: THREE.Mesh;
  /**
   * Show the terrain under the bike at playhead `time_s`, or hide it when there is none.
   * Returns the height the camera should follow [m] (0 when hidden).
   */
  update(context: ActiveTrailContext | null, time_s: number): number;
  dispose(): void;
}

export function createTerrainFloor(): TerrainFloorHandle {
  const surfaceMaterial = new THREE.MeshStandardMaterial({
    color: '#1b2531',
    metalness: 0.1,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#33475d' });
  const surface = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial);
  surface.name = 'terrain-surface';
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMaterial);
  const group = new THREE.Group();
  group.name = 'terrain-floor';
  group.visible = false;
  group.add(surface, lines);

  let key = '';
  /** Running sum of the profile heights, for the camera's moving average. */
  let sums = new Float64Array(1);

  const build = ({ trail, wheelSetup }: ActiveTrailContext) => {
    const { scenarioId, riderSpeed_mps: v } = trail;
    const length_m = v * TRAIL_SCENARIOS[scenarioId].duration_s;
    const count = Math.ceil((BEHIND_M + length_m + AHEAD_M) / STEP_M) + 1;
    const frontX_m = getFrontAxleX_m(wheelSetup);

    const positions = new Float32Array(count * 6);
    const indices = new Uint32Array((count - 1) * 6);
    const linePositions: number[] = [];
    const lineEvery = Math.round(CROSS_LINE_SPACING_M / STEP_M);
    const sample = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
    sums = new Float64Array(count + 1);

    for (let i = 0; i < count; i++) {
      const d_m = -BEHIND_M + i * STEP_M;
      sampleTerrainInto(scenarioId, d_m / v, v, 'front', wheelSetup, sample);
      const x = frontX_m + d_m;
      const y = sample.elevation_m;
      positions.set([x, y, -HALF_WIDTH_M, x, y, HALF_WIDTH_M], i * 6);
      sums[i + 1] = sums[i]! + y;
      if (i % lineEvery === 0) {
        linePositions.push(x, y + 0.002, -HALF_WIDTH_M, x, y + 0.002, HALF_WIDTH_M);
      }
      if (i < count - 1) {
        const a = i * 2;
        indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
      }
    }

    surface.geometry.dispose();
    surface.geometry = new THREE.BufferGeometry();
    surface.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    surface.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    surface.geometry.computeVertexNormals();
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry();
    lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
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

  return {
    group,
    surface,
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
      return averageHeight(d_m);
    },
    dispose() {
      surface.geometry.dispose();
      lines.geometry.dispose();
      surfaceMaterial.dispose();
      lineMaterial.dispose();
    },
  };
}

export function TerrainFloor({ ref }: { readonly ref: Ref<TerrainFloorHandle> }) {
  const floor = useMemo(createTerrainFloor, []);
  useImperativeHandle(ref, () => floor, [floor]);
  useEffect(() => () => floor.dispose(), [floor]);
  return <primitive object={floor.group} />;
}
