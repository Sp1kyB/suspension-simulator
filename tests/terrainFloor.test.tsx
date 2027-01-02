/** M6-07 / Gate 4 item 7: the floor is the same filtered terrain the solver and the graph use. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { getFrameGeometry } from '../src/physics/constants/frameGeometry';
import { runFullBikeTrailSimulation } from '../src/physics/solvers';
import {
  BERMS_CORNER_G,
  evaluateExternalG,
  getBermLean_rad,
  getBermSections_m,
  MIXED_BERM_CORNER_G,
} from '../src/physics/tracks/scenarios';
import { createTerrainFloor, getBankHeight_m, getFrontAxleX_m } from '../src/scene/TerrainFloor';
import type { BikeSetupTuning, TrailScenarioId, WheelSetupId } from '../src/types/contracts';

const SCENARIOS: TrailScenarioId[] = [
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'mixedEnduro',
  'rockGarden',
  'slopedDrop',
  'jumpLine',
];

/** Floor height under the wheel line at world x, read off the drawn vertices. */
function floorHeightAt(mesh: THREE.Mesh, x: number): number {
  const pos = mesh.geometry.getAttribute('position');
  mesh.updateWorldMatrix(true, false);
  const offset = mesh.getWorldPosition(new THREE.Vector3()).x;
  const local = x - offset;
  // Vertices come in slices of equal x, in rising x. A flat floor has only its two edges; a banked
  // one has a column on the wheel line
  let columns = 1;
  while (pos.getX(columns) === pos.getX(0)) columns++;
  let line = 0;
  for (let k = 0; k < columns; k++) if (pos.getZ(k) === 0) line = k;
  let lo = 0;
  let hi = pos.count / columns - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pos.getX(mid * columns) <= local) lo = mid;
    else hi = mid;
  }
  const a = (local - pos.getX(lo * columns)) / (pos.getX(hi * columns) - pos.getX(lo * columns));
  return pos.getY(lo * columns + line) * (1 - a) + pos.getY(hi * columns + line) * a;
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

  const trail = { scenarioId: 'squareEdgeHits' as const, riderSpeed_mps: 7.5 };
  const context = { trail, wheelSetup: '29er' as const };

  it('widens the square cells with speed, so a 60 Hz frame never moves the grid half a cell', () => {
    const floor = createTerrainFloor();
    for (const [speed, cell] of [[2, 0.25], [3.75, 0.25], [4, 0.5], [7.5, 0.5], [8, 1], [15, 1]] as const) {
      floor.update({ ...context, trail: { ...trail, riderSpeed_mps: speed } }, 1);
      const cross = floor.crossLines.geometry.getAttribute('position');
      const perLine = (8 / cell) * 2;
      expect(cross.getX(perLine) - cross.getX(0)).toBeCloseTo(cell, 5);
      expect(cross.getZ(1) - cross.getZ(0)).toBeCloseTo(cell, 6);
      const lanes = floor.laneLines.geometry.getAttribute('position');
      expect(lanes.getZ(1) - lanes.getZ(0)).toBeCloseTo(cell, 6);
      expect(speed / 60 / cell).toBeLessThanOrEqual(0.2500001);
    }
    floor.dispose();
  });

  it('grids the floor both ways, with the longitudinal lines following the profile (T-02)', () => {
    const floor = createTerrainFloor();
    // 9 s into mixedEnduro is the drop lip, so the drawn stretch has real height in it
    floor.update({ ...context, trail: { ...trail, scenarioId: 'mixedEnduro' } }, 9);
    const lanes = floor.laneLines.geometry;
    const pos = lanes.getAttribute('position');
    const { start, count } = lanes.drawRange;
    const lanesZ = new Set<number>();
    let worst = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let n = start; n < start + count; n += 2) {
      const a = lanes.index!.getX(n);
      const b = lanes.index!.getX(n + 1);
      expect(pos.getZ(a)).toBe(pos.getZ(b));
      expect(pos.getX(b)).toBeGreaterThan(pos.getX(a));
      lanesZ.add(pos.getZ(a));
      minY = Math.min(minY, pos.getY(a));
      maxY = Math.max(maxY, pos.getY(a));
      // Midway along the segment it still lies just above the surface
      const x = (pos.getX(a) + pos.getX(b)) / 2 + floor.group.position.x;
      const y = (pos.getY(a) + pos.getY(b)) / 2;
      worst = Math.max(worst, Math.abs(y - floorHeightAt(floor.surface, x) - 0.002));
    }
    // 0.5 m apart at 7.5 m/s: both edges and the wheel track (z = 0) included
    expect([...lanesZ].sort((p, q) => p - q)).toEqual(Array.from({ length: 17 }, (_, k) => -4 + k / 2));
    expect(worst).toBeLessThan(0.0005);
    expect(maxY - minY).toBeGreaterThan(0.03);

    const cross = floor.crossLines.geometry.getAttribute('position');
    // 16 pieces per cross line: one 8 m piece reaching behind the camera is not drawn in software WebGL
    for (let v = 0; v < 32; v += 2) {
      expect(cross.getZ(v)).toBeCloseTo(-4 + v / 4, 6);
      expect(cross.getX(v)).toBe(cross.getX(0));
      expect(cross.getZ(v + 1) - cross.getZ(v)).toBeCloseTo(0.5, 6);
    }
    // Square cells in plan view: cross lines are as far apart as the lanes
    expect(cross.getX(32) - cross.getX(0)).toBeCloseTo(0.5, 5);
    expect(floor.crossLines.geometry.drawRange.count).toBeGreaterThan(100);
    floor.dispose();
  });

  it('realistic ground swaps in a repeatable dirt texture without the grid, and back (T-05)', () => {
    const floor = createTerrainFloor();
    floor.update(context, 3);
    const plain = floor.surface.material;
    floor.setRealistic(true);
    const textured = floor.surface.material as THREE.MeshLambertMaterial;
    expect(textured.map).toBeInstanceOf(THREE.DataTexture);
    expect(floor.crossLines.visible || floor.laneLines.visible).toBe(false);
    const other = createTerrainFloor();
    other.setRealistic(true);
    const again = (other.surface.material as THREE.MeshLambertMaterial).map as THREE.DataTexture;
    expect(again.image.data).toEqual((textured.map as THREE.DataTexture).image.data);

    floor.setRealistic(false);
    expect(floor.surface.material).toBe(plain);
    expect(floor.crossLines.visible && floor.laneLines.visible).toBe(true);
    floor.setRealistic(true);
    expect(floor.surface.material).toBe(textured);
    floor.dispose();
    other.dispose();
  });

  it('T-34: berm sections are exactly the stretches that carry a cornering load', () => {
    for (const scenarioId of SCENARIOS) {
      const sections = getBermSections_m(scenarioId);
      if (scenarioId !== 'bermsGOuts' && scenarioId !== 'mixedEnduro') {
        expect(sections).toEqual([]);
        continue;
      }
      expect(sections.length).toBe(scenarioId === 'bermsGOuts' ? 2 : 1);
      // The rear end takes no braking share on these courses, so any g is the berm's
      for (let d = 0.05; d < 90; d += 0.1) {
        const inBerm = sections.some(([a, b]) => d > a && d < b);
        expect(evaluateExternalG(scenarioId, d / 7.5, 7.5, 'rear') > 0).toBe(inBerm);
      }
    }
  });

  it('T-34: leans by the angle that gives the berm load, easing in and out', () => {
    for (const [scenarioId, peakG] of [
      ['bermsGOuts', BERMS_CORNER_G],
      ['mixedEnduro', MIXED_BERM_CORNER_G],
    ] as const) {
      for (const [start, end] of getBermSections_m(scenarioId)) {
        const mid = (start + end) / 2;
        expect(1 / Math.cos(getBermLean_rad(scenarioId, mid))).toBeCloseTo(1 + peakG, 9);
        // No step in the angle or its rate at either end
        for (const [edge, inward] of [[start, 1], [end, -1]] as const) {
          expect(getBermLean_rad(scenarioId, edge)).toBe(0);
          expect(getBermLean_rad(scenarioId, edge - inward * 0.01)).toBe(0);
          expect(getBermLean_rad(scenarioId, edge + inward * 0.01)).toBeLessThan(1e-4);
        }
        for (let d = start; d < end; d += 0.01) {
          const step = getBermLean_rad(scenarioId, d + 0.01) - getBermLean_rad(scenarioId, d);
          expect(Math.abs(step)).toBeLessThan(0.005);
        }
      }
    }
    expect(getBermLean_rad('rockGarden', 12)).toBe(0);
  });

  it('T-34: the bank under the wheel line has the lean angle and rises away from the camera', () => {
    for (const lean of [0.2, 0.7, 1.135]) {
      for (const z of [-0.001, 0.001]) {
        expect(getBankHeight_m(z, lean) / -z).toBeCloseTo(Math.tan(lean), 1);
      }
      // Concave: curving down to flat inside the corner, and no higher than its lip outside
      expect(getBankHeight_m(2, lean)).toBeCloseTo(getBankHeight_m(4, lean), 9);
      expect(getBankHeight_m(2, lean)).toBeLessThan(0);
      expect(getBankHeight_m(-4, lean)).toBe(0);
      let top = 0;
      for (let z = -2; z <= 0; z += 0.01) top = Math.max(top, getBankHeight_m(z, lean));
      expect(top).toBeCloseTo(0.7 * Math.sin(lean), 3);
    }
    expect(getBankHeight_m(-0.3, 0)).toBe(0);
    expect(getBankHeight_m(0.3, 0)).toBe(0);
  });

  const bermTrail = { scenarioId: 'bermsGOuts' as const, riderSpeed_mps: 7.5 };
  const bermContext = { trail: bermTrail, wheelSetup: '29er' as const };
  const rearX = getFrameGeometry('29er').pAxle0.x / 1000;
  const frontX = getFrontAxleX_m('29er');
  const firstBerm = getBermSections_m('bermsGOuts')[0]!;
  /** Time at which the middle of the bike is at the middle of the first berm. */
  const midBerm_s = ((firstBerm[0] + firstBerm[1]) / 2 + (frontX - rearX) / 2) / 7.5;

  it('T-34: banks the drawn ground, grid lines included, through a berm only', () => {
    const floor = createTerrainFloor();
    floor.update(bermContext, midBerm_s);
    // A cross line's distance, near the middle of the berm
    const probe = 14;
    const x = frontX + probe - 7.5 * midBerm_s;
    const lean = getBermLean_rad('bermsGOuts', probe);
    for (const object of [floor.surface, floor.laneLines, floor.crossLines]) {
      const pos = object.geometry.getAttribute('position');
      object.updateWorldMatrix(true, false);
      const p = new THREE.Vector3();
      const line = floorHeightAt(floor.surface, x);
      let found = 0;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld);
        if (Math.abs(p.x - x) > 0.05 || Math.abs(p.z + 0.25) > 0.002) continue;
        found++;
        expect(p.y - line).toBeCloseTo(0.25 * Math.tan(lean), 1);
      }
      // The lanes are 0.5 m apart, so none runs at this z
      if (object !== floor.laneLines) expect(found).toBeGreaterThan(0);
    }
    floor.dispose();
  });

  it('T-34: rolls the bike about its tyre contacts to sit square on the bank', () => {
    const floor = createTerrainFloor();
    const bike = new THREE.Group();
    const wheelbase = frontX - rearX;
    const contacts = (time_s: number) => {
      floor.update(bermContext, time_s);
      return [rearX, frontX].map((x) => new THREE.Vector3(x, floorHeightAt(floor.surface, x), 0));
    };
    for (const t of [midBerm_s, 1.5, 2.4]) {
      const both = contacts(t);
      floor.leanOnBank(bike, t);
      bike.updateMatrixWorld(true);
      for (const contact of both) {
        expect(contact.clone().applyMatrix4(bike.matrixWorld).distanceTo(contact)).toBeLessThan(1e-3);
      }
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(bike.quaternion);
      const lean = getBermLean_rad('bermsGOuts', 7.5 * t - wheelbase / 2);
      // Top of the bike towards the inside of the corner (+z), the angle of the bank from upright
      expect(up.z).toBeCloseTo(Math.sin(lean), 2);
      expect(up.y).toBeCloseTo(Math.cos(lean), 2);
    }

    const upright = () => {
      expect(bike.position.length()).toBe(0);
      expect(bike.quaternion.w).toBe(1);
    };
    const leanAgain = () => {
      floor.update(bermContext, midBerm_s);
      floor.leanOnBank(bike, midBerm_s);
      expect(bike.quaternion.w).toBeLessThan(0.9);
    };
    // Before the berm
    floor.update(bermContext, 0.5);
    floor.leanOnBank(bike, 0.5);
    upright();
    // No trail: Live modes
    leanAgain();
    floor.update(null, midBerm_s);
    floor.leanOnBank(bike, midBerm_s);
    upright();
    // A course without berms
    leanAgain();
    floor.update({ trail: { scenarioId: 'rockGarden', riderSpeed_mps: 7.5 }, wheelSetup: '29er' }, 2);
    floor.leanOnBank(bike, 2);
    upright();
    floor.dispose();
  });
});
