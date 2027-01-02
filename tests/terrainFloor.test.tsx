/** M6-07 / Gate 4 item 7: the floor is the same filtered terrain the solver and the graph use. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { getFrameGeometry } from '../src/physics/constants/frameGeometry';
import { runFullBikeTrailSimulation } from '../src/physics/solvers';
import { evaluateExternalG, getBermSections_m } from '../src/physics/tracks/scenarios';
import { createTerrainFloor, getFrontAxleX_m } from '../src/scene/TerrainFloor';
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

  /** Vertices of the bank inside the current draw range. */
  function drawnBank(floor: ReturnType<typeof createTerrainFloor>): THREE.Vector3[] {
    const { index, drawRange } = floor.berm.geometry;
    const pos = floor.berm.geometry.getAttribute('position');
    floor.group.updateWorldMatrix(true, true);
    const points: THREE.Vector3[] = [];
    for (let n = drawRange.start; n < drawRange.start + drawRange.count; n++) {
      points.push(
        new THREE.Vector3()
          .fromBufferAttribute(pos, index!.getX(n))
          .applyMatrix4(floor.berm.matrixWorld),
      );
    }
    return points;
  }

  it('T-34: banks the far side of each berm, rising and falling over it, scrolling with the ground', () => {
    const floor = createTerrainFloor();
    const bermContext = { trail: { scenarioId: 'bermsGOuts' as const, riderSpeed_mps: 7.5 }, wheelSetup: '29er' as const };
    const frontX = getFrontAxleX_m('29er');
    const [start, end] = getBermSections_m('bermsGOuts')[0]!;
    const mid = (start + end) / 2;

    floor.update(bermContext, mid / 7.5);
    const bank = drawnBank(floor);
    expect(bank.length).toBeGreaterThan(0);
    // Wholly behind the trail as the default camera (+z) sees it, so it never hides the bike
    expect(Math.max(...bank.map((p) => p.z))).toBeLessThanOrEqual(-0.45);
    /** Crest height above the floor under the front wheel line, at course distance d. */
    const riseAt = (d: number, time_s: number) => {
      floor.update(bermContext, time_s);
      const x = frontX + d - 7.5 * time_s;
      const near = drawnBank(floor).filter((p) => Math.abs(p.x - x) < 0.07);
      expect(near.length).toBeGreaterThan(0);
      return Math.max(...near.map((p) => p.y)) - floorHeightAt(floor.surface, x);
    };
    expect(riseAt(mid, mid / 7.5)).toBeCloseTo(0.7, 1);
    expect(riseAt(start + 0.125, (start + 2) / 7.5)).toBeLessThan(0.05);
    expect(riseAt(end - 0.125, (end - 2) / 7.5)).toBeLessThan(0.05);
    // The same point of the course, a metre further back a moment later
    expect(riseAt(mid, (mid + 1) / 7.5)).toBeCloseTo(0.7, 1);

    // Nothing drawn past the end of the floor, or when no berm is near
    floor.update(bermContext, 0);
    expect(drawnBank(floor).length).toBe(0);
    floor.update(bermContext, 5 / 7.5);
    const plain = floor.berm.material;
    for (const p of drawnBank(floor)) expect(p.x - frontX).toBeLessThanOrEqual(9.2);

    floor.setRealistic(true);
    expect(floor.berm.material).toBe(floor.surface.material);
    expect(floor.bermLines.visible).toBe(false);
    floor.setRealistic(false);
    expect(floor.berm.material).toBe(plain);
    expect(floor.bermLines.visible).toBe(true);
    floor.dispose();
  });

  it('T-34: draws no bank on a course without berms, also after one with them', () => {
    const floor = createTerrainFloor();
    const wheelSetup = '29er' as const;
    floor.update({ trail: { scenarioId: 'mixedEnduro', riderSpeed_mps: 7.5 }, wheelSetup }, 4.5);
    expect(drawnBank(floor).length).toBeGreaterThan(0);
    floor.update({ trail: { scenarioId: 'rockGarden', riderSpeed_mps: 7.5 }, wheelSetup }, 1);
    expect(floor.berm.geometry.getAttribute('position').count).toBe(0);
    expect(floor.berm.geometry.drawRange.count).toBe(0);
    floor.dispose();
  });
});
