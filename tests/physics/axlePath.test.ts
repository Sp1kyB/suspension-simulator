/** #92: the axle follows a rigid wheel rolling over the real ground, not a tuned rounding of it. */
import { describe, expect, it } from 'vitest';
import { WHEEL_SETUP_CHASSIS_PROFILES } from '../../src/physics/constants/oemSpecs';
import { TREAD_SMOOTHING_M } from '../../src/physics/tracks/axlePath';
import { evaluateRawTerrainElevation_m, sampleTerrain } from '../../src/physics/tracks/scenarios';
import type { TrailScenarioId } from '../../src/types/contracts';

const V_MPS = 7.5;
const SCENARIOS: readonly TrailScenarioId[] = [
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'mixedEnduro',
  'rockGarden',
  'slopedDrop',
  'jumpLine',
];
const EDGES = [
  ['squareEdgeHits', 5.0, 0.055],
  ['squareEdgeHits', 9.5, 0.085],
  ['squareEdgeHits', 14.5, 0.115],
  ['mixedEnduro', 48.0, 0.055],
  ['mixedEnduro', 53.25, 0.08],
  ['mixedEnduro', 58.5, 0.105],
] as const;
const WHEELS = [
  ['front', '29er'],
  ['rear', '29er'],
  ['rear', 'mullet'],
] as const;

describe('Axle path of a rigid wheel (#92)', () => {
  for (const [end, wheelSetup] of WHEELS) {
    const profile = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
    const R = end === 'front' ? profile.frontWheelRadius_m : profile.rearWheelRadius_m;
    const at = (id: TrailScenarioId, d: number) =>
      sampleTerrain(id, d / V_MPS, V_MPS, end, wheelSetup);

    it.each(EDGES)(`${end} ${wheelSetup}: %s edge at %f m matches the circle geometry`, (id, edge_m, h) => {
      const deck_m = id === 'mixedEnduro' ? 1.2 : 0;
      const reach_m = Math.sqrt(2 * R * h - h * h);
      // Pivoting about the corner: the hub stays one radius from it until it is directly above
      const circle = (x: number) =>
        x < -reach_m ? 0 : x > 0 ? h : h - R + Math.sqrt(R * R - x * x);
      let peak = 0;
      for (let x = -reach_m - 0.05; x < 0.1; x += 0.0037) {
        let expected = 0;
        for (let j = 0; j < 200; j++) {
          expected += circle(x + TREAD_SMOOTHING_M * ((j + 0.5) / 200 - 0.5)) / 200;
        }
        const s = at(id, edge_m + x);
        expect(Math.abs(s.elevation_m - deck_m - expected)).toBeLessThan(2e-5);
        peak = Math.max(peak, s.velocity_mps);
      }
      // First touch is the steepest point; the tread takes the last few percent off it
      const touch_mps = (V_MPS * reach_m) / (R - h);
      expect(peak / touch_mps).toBeGreaterThan(0.9);
      expect(peak / touch_mps).toBeLessThan(1);
    });

    it(`${end} ${wheelSetup}: the wheel bridges the gaps between braking bumps`, () => {
      let low = Infinity;
      let high = -Infinity;
      for (let d = 6; d < 12; d += 0.0005) {
        const z = at('brakingBumps', d).elevation_m;
        low = Math.min(low, z);
        high = Math.max(high, z);
      }
      expect(high - low).toBeGreaterThan(0.0305);
      expect(high - low).toBeLessThan(0.032);
    });

    it.each(SCENARIOS)(`${end} ${wheelSetup}: velocity is the derivative of elevation on %s`, (id) => {
      const step = 1e-5;
      for (let d = 0.0123; d < 75; d += 0.0107) {
        const numeric = (at(id, d + step).elevation_m - at(id, d - step).elevation_m) / (2 * step);
        expect(Math.abs(at(id, d).velocity_mps / V_MPS - numeric)).toBeLessThan(2e-3);
      }
    });
  }

  it('rises at about 7.2 m/s on the tallest edge with a 29-inch wheel', () => {
    let peak = 0;
    for (let d = 14; d < 14.5; d += 0.0005) {
      peak = Math.max(peak, sampleTerrain('squareEdgeHits', d / V_MPS, V_MPS, 'front').velocity_mps);
    }
    expect(Math.abs(peak - 7.2)).toBeLessThan(0.1);
  });

  it('keeps the ground a vertical step', () => {
    for (const [id, edge_m, h] of EDGES) {
      const deck_m = id === 'mixedEnduro' ? 1.2 : 0;
      expect(evaluateRawTerrainElevation_m(id, edge_m - 1e-9)).toBeCloseTo(deck_m, 9);
      expect(evaluateRawTerrainElevation_m(id, edge_m)).toBeCloseTo(deck_m + h, 9);
    }
  });
});
