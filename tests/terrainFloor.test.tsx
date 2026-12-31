/** M6-07 / Gate 4 item 7: the floor is the same filtered terrain the solver and the graph use. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { getFrameGeometry } from '../src/physics/constants/frameGeometry';
import { runFullBikeTrailSimulation } from '../src/physics/solvers';
import { createTerrainFloor, getFrontAxleX_m } from '../src/scene/TerrainFloor';
import type { BikeSetupTuning, TrailScenarioId, WheelSetupId } from '../src/types/contracts';

const SCENARIOS: TrailScenarioId[] = [
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'mixedEnduro',
];

/** Floor height at world x, read off the drawn vertices. */
function floorHeightAt(mesh: THREE.Mesh, x: number): number {
  const pos = mesh.geometry.getAttribute('position');
  mesh.updateWorldMatrix(true, false);
  const offset = mesh.getWorldPosition(new THREE.Vector3()).x;
  const local = x - offset;
  // Vertices come in pairs (left, right) in rising x
  let lo = 0;
  let hi = pos.count / 2 - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pos.getX(mid * 2) <= local) lo = mid;
    else hi = mid;
  }
  const a = (local - pos.getX(lo * 2)) / (pos.getX(hi * 2) - pos.getX(lo * 2));
  return pos.getY(lo * 2) * (1 - a) + pos.getY(hi * 2) * a;
}

describe('TerrainFloor', () => {
  for (const wheelSetup of ['29er', 'mullet'] as WheelSetupId[]) {
    const setup: BikeSetupTuning = {
      front: { ...getDefaultTuningForPlatform('fox38'), wheelSetup },
      rear: { ...getDefaultTuningForPlatform('floatX2'), wheelSetup },
    };
    for (const scenarioId of SCENARIOS) {
      for (const speed of [2, 7.5, 15]) {
        it(`${wheelSetup} ${scenarioId} at ${speed} m/s: under the front wheel within 1 mm of terrainZ_m`, () => {
          const trail = { scenarioId, riderSpeed_mps: speed };
          const { ends } = runFullBikeTrailSimulation(setup, trail);
          const floor = createTerrainFloor();
          const context = { trail, wheelSetup };
          const slab = ends.front.slab;
          let worst = 0;
          for (let i = 0; i < slab.sampleCount; i += 7) {
            floor.update(context, slab.time_s[i]!);
            const z = floorHeightAt(floor.surface, getFrontAxleX_m(wheelSetup));
            worst = Math.max(worst, Math.abs(z - slab.terrainZ_m[i]!));
          }
          floor.dispose();
          expect(worst).toBeLessThan(0.001);
        });
      }
    }
  }

  it('reaches 3 m behind and 6 m ahead, is 8 m wide, and is rebuilt only for new terrain', () => {
    const floor = createTerrainFloor();
    const context = { trail: { scenarioId: 'mixedEnduro' as const, riderSpeed_mps: 7.5 }, wheelSetup: '29er' as const };
    const geom = getFrameGeometry('29er');
    const rearX = geom.pAxle0.x / 1000;
    for (const t of [0, 6, 12]) {
      floor.update(context, t);
      const box = new THREE.Box3().setFromObject(floor.group);
      expect(box.min.x).toBeLessThan(rearX - 3);
      expect(box.max.x).toBeGreaterThan(getFrontAxleX_m('29er') + 6);
      expect(box.max.z - box.min.z).toBeCloseTo(8, 6);
    }
    const geometry = floor.surface.geometry;
    floor.update({ ...context }, 3);
    expect(floor.surface.geometry).toBe(geometry);
    floor.update({ ...context, trail: { ...context.trail, riderSpeed_mps: 8 } }, 3);
    expect(floor.surface.geometry).not.toBe(geometry);
    floor.dispose();
  });

  it('hides without a trail, and follows terrain averaged over ±2 m for the camera', () => {
    const floor = createTerrainFloor();
    expect(floor.update(null, 1)).toBe(0);
    expect(floor.group.visible).toBe(false);
    const context = { trail: { scenarioId: 'mixedEnduro' as const, riderSpeed_mps: 7.5 }, wheelSetup: '29er' as const };
    // Flat raised deck before the chatter
    expect(floor.update(context, 0.2)).toBeCloseTo(1.2, 3);
    expect(floor.group.visible).toBe(true);
    // At the drop lip (d = 67.5 m) the camera is part way down, not stepping
    const atLip = floor.update(context, 9.0);
    expect(atLip).toBeGreaterThan(0.2);
    expect(atLip).toBeLessThan(1.2);
    expect(Math.abs(floor.update(context, 9.005) - atLip)).toBeLessThan(0.05);
    floor.dispose();
  });
});
