/** PR-5 (T-09, #134): Rock Garden, Sloped Drop and Jump Line. */
import { describe, expect, it } from 'vitest';
import {
  TRAIL_SCENARIOS,
  WHEEL_SETUP_CHASSIS_PROFILES,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  FullBikeSolver,
  runFullBikeTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';
import {
  evaluateBrakingDecel_g,
  evaluateExternalG,
  evaluateRawTerrainElevation_m,
  getScenarioHitWindows,
  sampleTerrain,
} from '../../src/physics/tracks/scenarios';
import type {
  BikeSetupTuning,
  SuspensionEnd,
  TrailScenarioId,
  WheelSetupId,
} from '../../src/types/contracts';

const V_MPS = 7.5;
const NEW_COURSES = ['rockGarden', 'slopedDrop', 'jumpLine'] as const satisfies readonly TrailScenarioId[];
const ENDS: readonly SuspensionEnd[] = ['front', 'rear'];
const ground = evaluateRawTerrainElevation_m;
const wheel = (id: TrailScenarioId, d_m: number, end: SuspensionEnd = 'front', setup: WheelSetupId = '29er') =>
  sampleTerrain(id, d_m / V_MPS, V_MPS, end, setup);

const bike = (
  rear: 'floatX2' | 'superDeluxeCoil' = 'floatX2',
  kg = 75,
  wheelSetup: WheelSetupId = '29er',
): BikeSetupTuning => ({
  front: { ...getDefaultTuningForPlatform('fox38', kg), wheelSetup },
  rear: { ...getDefaultTuningForPlatform(rear, kg), wheelSetup },
});

describe('Ground shape (T-09)', () => {
  it('Rock Garden: 20 rocks, 40 to 95 mm high, at uneven spacing', () => {
    const crests: { d: number; h: number }[] = [];
    for (let i = 3001; i < 20_000; i++) {
      const at = (k: number) => ground('rockGarden', k / 1000);
      if (at(i) > at(i - 1) && at(i) >= at(i + 1)) crests.push({ d: i / 1000, h: at(i) });
    }
    expect(crests).toHaveLength(20);
    const heights = crests.map((c) => c.h);
    expect(Math.min(...heights)).toBeCloseTo(0.04, 6);
    expect(Math.max(...heights)).toBeCloseTo(0.095, 6);
    const gaps = crests.slice(1).map((c, i) => c.d - crests[i]!.d);
    expect(Math.min(...gaps)).toBeGreaterThan(0.4);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(1.8);
    expect(ground('rockGarden', 4)).toBe(0);
    expect(ground('rockGarden', 18.5)).toBe(0);
  });

  it('Sloped Drop: 1.0 m step onto a shelf, then a 25% landing slope that eases to flat', () => {
    expect(ground('slopedDrop', 0)).toBeCloseTo(2, 9);
    expect(ground('slopedDrop', 5)).toBeCloseTo(2, 9);
    expect(ground('slopedDrop', 5.1)).toBeCloseTo(1, 9);
    expect(ground('slopedDrop', 7)).toBeCloseTo(1, 9);
    expect(ground('slopedDrop', 8) - ground('slopedDrop', 9)).toBeCloseTo(0.25, 9);
    expect(ground('slopedDrop', 10)).toBeCloseTo(0.25, 9);
    expect(ground('slopedDrop', 12)).toBeCloseTo(0, 9);
    // No kink where the slope meets the run-out
    const slope = (d: number) => (ground('slopedDrop', d + 1e-5) - ground('slopedDrop', d - 1e-5)) / 2e-5;
    expect(slope(9.999)).toBeCloseTo(slope(10.001), 3);
    expect(slope(11.999)).toBeCloseTo(0, 3);
  });

  it.each([
    // kicker start, lip, end of table, end of landing [m], height [m], lip slope
    [6, 9.4, 10.6, 14.4, 0.612, 0.36],
    [20, 23.4, 24.9, 29.1, 0.68, 0.4],
    [35, 38.4, 40.2, 44.8, 0.748, 0.44],
  ])('Jump Line: tabletop from %f m', (start, lip, knuckle, end, height, lipSlope) => {
    expect(ground('jumpLine', start)).toBe(0);
    expect(ground('jumpLine', lip)).toBeCloseTo(height, 9);
    expect(ground('jumpLine', (lip + knuckle) / 2)).toBeCloseTo(height, 9);
    expect(ground('jumpLine', knuckle)).toBeCloseTo(height, 9);
    expect(ground('jumpLine', end)).toBeCloseTo(0, 9);
    const rise = ground('jumpLine', lip - 1e-4) - ground('jumpLine', lip - 2e-4);
    expect(rise / 1e-4).toBeCloseTo(lipSlope, 3);
  });
});

describe('Rolling-wheel input (T-09)', () => {
  it.each(NEW_COURSES)('%s: each wheel follows the circle rolled over the ground, tread-averaged', (id) => {
    for (const wheelSetup of ['29er', 'mullet', '27.5'] as const) {
      for (const end of ENDS) {
        const chassis = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
        const R = end === 'front' ? chassis.frontWheelRadius_m : chassis.rearWheelRadius_m;
        // Brute force, written apart from axlePath.ts. Drop faces are read directly, so skip that one
        const hub = (d: number) => {
          let z = -Infinity;
          for (let x = -R; x <= R; x += 0.001) {
            z = Math.max(z, ground(id, d + x) + Math.sqrt(Math.max(0, R * R - x * x)) - R);
          }
          return z;
        };
        for (let d = 0.5; d < 50; d += 0.377) {
          if (id === 'slopedDrop' && d > 4.5 && d < 5.6) continue;
          let expected = 0;
          for (let j = 0; j < 20; j++) expected += hub(d - 0.0095 + j * 0.001) / 20;
          expect(Math.abs(wheel(id, d, end, wheelSetup).elevation_m - expected), `${end} ${wheelSetup} ${d}`).toBeLessThan(1e-3);
        }
      }
    }
  });

  it('a smaller wheel climbs the rocks more sharply', () => {
    const steepest = (setup: WheelSetupId) => {
      let peak = 0;
      for (let d = 4; d < 18.5; d += 0.002) peak = Math.max(peak, wheel('rockGarden', d, 'rear', setup).velocity_mps);
      return peak;
    };
    expect(steepest('mullet')).toBeGreaterThan(steepest('29er'));
  });

  it('adds no cornering load or braking, and has hit windows on the course', () => {
    for (const id of NEW_COURSES) {
      for (let d = 0; d < 60; d += 0.5) {
        for (const end of ENDS) expect(evaluateExternalG(id, d / V_MPS, V_MPS, end)).toBe(0);
        expect(evaluateBrakingDecel_g(id, d)).toBe(0);
      }
      for (const [from_s, to_s] of getScenarioHitWindows(id, V_MPS)) {
        expect(from_s).toBeGreaterThan(0);
        expect(to_s).toBeGreaterThan(from_s);
        expect(to_s).toBeLessThan(TRAIL_SCENARIOS[id].duration_s);
      }
    }
    expect(getScenarioHitWindows('jumpLine', V_MPS)).toHaveLength(3);
  });
});

/** Longest stretch with the tyre off the ground [s], and when it starts, for each end. */
function flights(id: TrailScenarioId, end: SuspensionEnd) {
  const { slab } = runFullBikeTrailSimulation(bike(), { scenarioId: id, riderSpeed_mps: V_MPS }).ends[end];
  const out: { takeoff_m: number; landing_m: number; time_s: number; impact_mps: number }[] = [];
  let from = -1;
  for (let i = 1; i < slab.sampleCount; i++) {
    const off = slab.tyreForce_N[i]! <= 1e-3;
    if (off && from < 0) from = i;
    if (!off && from >= 0) {
      const time_s = slab.time_s[i]! - slab.time_s[from]!;
      const wheelbase_m = WHEEL_SETUP_CHASSIS_PROFILES['29er'].wheelbase_m;
      const d = (k: number) => slab.time_s[k]! * V_MPS - (end === 'rear' ? wheelbase_m : 0);
      const dt = slab.time_s[i - 1]! - slab.time_s[i - 2]!;
      const closing = (k: number) => slab.unsprungZ_m[k]! - slab.terrainZ_m[k]!;
      if (time_s > 0.25) {
        out.push({
          takeoff_m: d(from),
          landing_m: d(i),
          time_s,
          impact_mps: (closing(i - 2) - closing(i - 1)) / dt,
        });
      }
      from = -1;
    }
  }
  return out;
}

describe('Ride behaviour at 7.5 m/s, 75 kg, stock dials (T-09)', () => {
  it('Jump Line: both wheels clear all three tables and land on the down slope', () => {
    for (const end of ENDS) {
      const jumps = flights('jumpLine', end);
      expect(jumps, end).toHaveLength(3);
      [[9.4, 10.6, 14.4], [23.4, 24.9, 29.1], [38.4, 40.2, 44.8]].forEach(([lip, knuckle, foot], i) => {
        expect(Math.abs(jumps[i]!.takeoff_m - lip!), `${end} ${i}`).toBeLessThan(0.5);
        expect(jumps[i]!.landing_m, `${end} ${i}`).toBeGreaterThan(knuckle!);
        expect(jumps[i]!.landing_m, `${end} ${i}`).toBeLessThan(foot!);
      });
    }
  });

  it('Sloped Drop: lands on the slope, more softly than Big Drop lands on the flat', () => {
    for (const end of ENDS) {
      const [sloped] = flights('slopedDrop', end);
      const [flat] = flights('bigDrop', end);
      expect(sloped!.landing_m, end).toBeGreaterThan(7);
      expect(sloped!.landing_m, end).toBeLessThan(10);
      expect(sloped!.impact_mps, end).toBeLessThan(0.8 * flat!.impact_mps);
    }
  });
});

describe('Solver stability on the new courses (T-09)', () => {
  it.each(NEW_COURSES)('%s: finite and inside the stroke limits over its whole speed range, 54 to 115 kg', (id) => {
    for (const rear of ['floatX2', 'superDeluxeCoil'] as const) {
      for (const kg of [54, 75, 115]) {
        const { minSpeed_mps, maxSpeed_mps } = TRAIL_SCENARIOS[id];
        for (const riderSpeed_mps of [minSpeed_mps, 5, 7.5, maxSpeed_mps]) {
          const label = `${rear} ${kg} kg ${riderSpeed_mps} m/s`;
          const run = runFullBikeTrailSimulation(bike(rear, kg), { scenarioId: id, riderSpeed_mps });
          for (const [end, max_m] of [['front', 0.17], ['rear', 0.065]] as const) {
            const { slab, kpis } = run.ends[end];
            for (const channel of [slab.stroke_m, slab.shaftVel_mps, slab.tyreForce_N, slab.sprungZ_m, slab.wheelOmega_radps]) {
              expect(channel.every(Number.isFinite), label).toBe(true);
            }
            expect(Math.min(...slab.stroke_m), label).toBeGreaterThan(-0.005);
            expect(kpis.peakTravel_mm, label).toBeLessThan((max_m + 0.002) * 1000);
          }
          expect(run.chassis.framePitch_rad.every((p) => Math.abs(p) < 1.2), label).toBe(true);
        }
      }
    }
  }, 60_000);

  it.each(NEW_COURSES)('%s: gains no energy once the bike is past the last obstacle', (id) => {
    const setup = bike();
    const solver = new FullBikeSolver(setup, {
      terrainMode: 'trail',
      trailConfig: { scenarioId: id, riderSpeed_mps: V_MPS },
      // Wheel spin is driven by the ground, so leave it out of the energy balance
      wheelSpinEnabled: false,
    });
    solver.initializeAtStaticEquilibrium(
      solveStaticSag(setup.front),
      solveStaticSag(setup.rear),
      wheel(id, 0).elevation_m,
    );
    const flatFrom_s = { rockGarden: 18.5, slopedDrop: 12.1, jumpLine: 45 }[id] / V_MPS + 0.25;
    let low_J = Infinity;
    let rise_J = 0;
    for (let i = 0; i < 8000; i++) {
      solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
      if ((i + 1) * BASE_PHYSICS_DT_S < flatFrom_s) continue;
      const energy_J = solver.computeMechanicalEnergy_J(0);
      rise_J = Math.max(rise_J, energy_J - low_J);
      low_J = Math.min(low_J, energy_J);
    }
    expect(Number.isFinite(low_J)).toBe(true);
    expect(rise_J).toBeLessThan(0.01);
  });
});
