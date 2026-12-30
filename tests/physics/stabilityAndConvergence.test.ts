import { describe, expect, it } from 'vitest';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  LiveSimulationStepper,
  QuarterBikeSolver,
  runTrailSimulation,
  solveUnloadedTopOutStroke,
} from '../../src/physics/solvers';
import { createKinematicsAdapterForPlatform } from '../../src/physics/kinematics';
import type { SuspensionTuningParams } from '../../src/types/contracts';
import { ALL_VARIANTS, buildDialCorners } from '../helpers/dialCorners';

const DROP_HEIGHT_M = 2.0;
const T_IMPACT_S = Math.sqrt((2 * DROP_HEIGHT_M) / GRAVITY_MPS2);
const TOTAL_SIM_S = 2.5;
/** Allowed energy rise per 1 ms step [J]; clean floating-point noise is below 1e-8 J. */
const MAX_ENERGY_RISE_J = 1e-6;

/** Runs one 2.0 m flat drop and returns every Gate 1 criterion it breaks. */
function findDropViolations(tuning: SuspensionTuningParams): string[] {
  const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
  const kin = createKinematicsAdapterForPlatform(
    tuning.platformId,
    tuning.rigMode,
    tuning.wheelSetup,
  );
  const topOutTravel_m = kin.solveWheelTravelFromStroke(solveUnloadedTopOutStroke(tuning));
  solver.setState(DROP_HEIGHT_M - topOutTravel_m, 0, DROP_HEIGHT_M, 0, 0);

  const maxAllowed_m = SUSPENSION_MODELS[tuning.platformId].maxStroke_m + 0.002;
  let minStroke_m = Infinity;
  let maxStroke_m = -Infinity;
  let prevEnergy_J = Infinity;
  let maxEnergyIncrease_J = 0;

  const steps = Math.round(TOTAL_SIM_S / BASE_PHYSICS_DT_S);
  for (let step = 0; step < steps; step++) {
    const t_s = step * BASE_PHYSICS_DT_S;
    solver.stepRK4(t_s, BASE_PHYSICS_DT_S);

    const st = solver.getState();
    for (let j = 0; j < 4; j++) {
      if (!Number.isFinite(st[j]!)) {
        return [`non-finite state[${j}] at t=${t_s.toFixed(3)}`];
      }
    }

    const { stroke_m } = kin.solveFromWheelCompression(st[2]! - st[0]!, st[3]! - st[1]!, false);
    if (!Number.isFinite(stroke_m)) {
      return [`non-finite stroke at t=${t_s.toFixed(3)}`];
    }
    minStroke_m = Math.min(minStroke_m, stroke_m);
    maxStroke_m = Math.max(maxStroke_m, stroke_m);

    if (t_s > T_IMPACT_S + 0.15) {
      const energy_J = solver.computeMechanicalEnergy_J(0);
      if (!Number.isFinite(energy_J)) {
        return [`non-finite energy at t=${t_s.toFixed(3)}`];
      }
      maxEnergyIncrease_J = Math.max(maxEnergyIncrease_J, energy_J - prevEnergy_J);
      prevEnergy_J = energy_J;
    }
  }

  const violations: string[] = [];
  if (minStroke_m < -0.005) {
    violations.push(`minStroke=${(minStroke_m * 1000).toFixed(3)} mm < -5 mm`);
  }
  if (maxStroke_m > maxAllowed_m) {
    violations.push(
      `maxStroke=${(maxStroke_m * 1000).toFixed(3)} mm > ${(maxAllowed_m * 1000).toFixed(3)} mm`,
    );
  }
  if (maxEnergyIncrease_J > MAX_ENERGY_RISE_J) {
    violations.push(`post-landing energy increased by ${maxEnergyIncrease_J.toExponential(2)} J`);
  }
  return violations;
}

describe('Gate 1 — Extreme Stress Stability (2.0 m Flat Drop)', () => {
  for (const [platformId, damperVariantId] of ALL_VARIANTS) {
    it(`${platformId}/${damperVariantId}: all 64 dial corners x 54/75/115 kg x 29er/mullet stay finite, bounded and dissipative`, () => {
      const corners = buildDialCorners(platformId, damperVariantId);
      expect(new Set(corners.map((c) => JSON.stringify(c))).size).toBe(64 * 3 * 2);

      const violations: string[] = [];
      for (const tuning of corners) {
        let found: string[];
        try {
          found = findDropViolations(tuning);
        } catch (err) {
          found = [String(err)];
        }
        for (const v of found) {
          violations.push(`${JSON.stringify(tuning)}: ${v}`);
        }
      }
      expect(violations).toEqual([]);
    }, 60_000);
  }

  it('clamps LiveSimulationStepper wall-clock delta to <= 50 ms on tab switch', () => {
    const tuning = getDefaultTuningForPlatform('fox38', 75, 'gripX2');
    const stepper = new LiveSimulationStepper('liveDrop', tuning, { dropHeight_m: 1.5 });

    // Simulate 5-second background tab freeze
    const ticks = stepper.advance(5.0);
    expect(ticks).toBeLessThanOrEqual(50);
    expect(stepper.getSimTime_s()).toBeCloseTo(0.05, 6);

    const latest = stepper.getLatestSample();
    expect(Number.isFinite(latest.stroke_m)).toBe(true);
    expect(Number.isFinite(latest.sprungAccG)).toBe(true);
    expect(Number.isFinite(latest.tyreForce_N)).toBe(true);
  });
});

describe('Gate 1 — 4x Timestep Convergence (1000 Hz Adaptive vs 4000 Hz Uniform)', () => {
  const convergenceCases = [
    { platformId: 'fox38', variantId: 'gripX2', scenarioId: 'mixedEnduro' },
    { platformId: 'floatX2', variantId: 'floatX2TwinTube', scenarioId: 'bigDrop' },
    { platformId: 'superDeluxeCoil', variantId: 'rc2t', scenarioId: 'squareEdgeHits' },
  ] as const;

  for (const { platformId, variantId, scenarioId } of convergenceCases) {
    it(`${platformId}/${variantId} on ${scenarioId} converges within < 1.0%`, () => {
      const tuning = getDefaultTuningForPlatform(platformId, 75, variantId);
      const trail = { scenarioId, riderSpeed_mps: 7.5 };

      const adaptive = runTrailSimulation(tuning, trail, {
        baseDt_s: 0.001,
        disableAdaptiveSubstepping: false,
      });
      const reference = runTrailSimulation(tuning, trail, {
        baseDt_s: 0.00025,
        disableAdaptiveSubstepping: true,
      });

      const strokeRelErr =
        Math.abs(adaptive.kpis.peakTravel_mm - reference.kpis.peakTravel_mm) /
        reference.kpis.peakTravel_mm;
      const rmsAccRelErr =
        Math.abs(adaptive.kpis.rmsChassisAccG - reference.kpis.rmsChassisAccG) /
        reference.kpis.rmsChassisAccG;

      expect(strokeRelErr).toBeLessThan(0.01);
      expect(rmsAccRelErr).toBeLessThan(0.01);
    });
  }
});
