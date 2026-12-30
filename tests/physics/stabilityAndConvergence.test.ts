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
import type {
  AirSpringSpec,
  CoilSpringSpec,
  DamperVariantId,
  HboPosition,
  SuspensionPlatformId,
  SuspensionTuningParams,
} from '../../src/types/contracts';

const ALL_VARIANTS: readonly {
  readonly platformId: SuspensionPlatformId;
  readonly damperVariantId: DamperVariantId;
}[] = [
  { platformId: 'fox38', damperVariantId: 'grip2' },
  { platformId: 'fox38', damperVariantId: 'gripX2' },
  { platformId: 'floatX2', damperVariantId: 'floatX2TwinTube' },
  { platformId: 'superDeluxeCoil', damperVariantId: 'rc2t' },
];

function buildCornerCases(
  platformId: SuspensionPlatformId,
  damperVariantId: DamperVariantId,
): SuspensionTuningParams[] {
  const model = SUSPENSION_MODELS[platformId];
  const damper = model.dampers[damperVariantId]!;
  const isAir = model.spring.type === 'air';
  const airSpec = isAir ? (model.spring as AirSpringSpec) : null;
  const coilSpec = !isAir ? (model.spring as CoilSpringSpec) : null;

  const base = getDefaultTuningForPlatform(platformId, 75, damperVariantId);

  const cases: SuspensionTuningParams[] = [];
  for (const riderMass_kg of [54, 115]) {
    for (const springExtreme of ['min', 'max'] as const) {
      for (const damperExtreme of ['open', 'closed'] as const) {
        const hboPos: HboPosition =
          damperExtreme === 'closed' ? 5 : 1;
        cases.push({
          ...base,
          riderMass_kg,
          airPsi: airSpec
            ? springExtreme === 'min'
              ? airSpec.minPsi
              : airSpec.maxPsi
            : base.airPsi,
          volumeTokens: airSpec
            ? springExtreme === 'min'
              ? airSpec.minTokens
              : airSpec.maxTokens
            : base.volumeTokens,
          coilRate_lbIn: coilSpec
            ? springExtreme === 'min'
              ? coilSpec.availableRates_lbIn[0]!
              : coilSpec.availableRates_lbIn[coilSpec.availableRates_lbIn.length - 1]!
            : base.coilRate_lbIn,
          coilPreloadTurns: coilSpec
            ? springExtreme === 'min'
              ? coilSpec.minPreloadTurns
              : coilSpec.maxPreloadTurns
            : base.coilPreloadTurns,
          lscClicksOut: damperExtreme === 'open' ? damper.lsc.maxClicksOut : 0,
          hscClicksOut: damperExtreme === 'open' ? damper.hsc.maxClicksOut : 0,
          lsrClicksOut: damperExtreme === 'open' ? damper.lsr.maxClicksOut : 0,
          hsrClicksOut: damper.hsr
            ? damperExtreme === 'open'
              ? damper.hsr.maxClicksOut
              : 0
            : 0,
          hboPosition: hboPos,
        });
      }
    }
  }
  return cases;
}

describe('Gate 1 — Extreme Stress Stability (2.0 m Flat Drop)', () => {
  it('produces 0 NaNs/Infinity, bounded stroke, and strictly monotonic post-landing energy decay', () => {
    const dropHeight_m = 2.0;
    const tImpact_s = Math.sqrt((2 * dropHeight_m) / GRAVITY_MPS2);
    const totalSim_s = 2.5;
    const steps = Math.round(totalSim_s / BASE_PHYSICS_DT_S);

    const violations: string[] = [];

    for (const { platformId, damperVariantId } of ALL_VARIANTS) {
      const model = SUSPENSION_MODELS[platformId];
      const corners = buildCornerCases(platformId, damperVariantId);

      for (let cIdx = 0; cIdx < corners.length; cIdx++) {
        const tuning = corners[cIdx]!;
        const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
        const kin = createKinematicsAdapterForPlatform(
          tuning.platformId,
          tuning.rigMode,
          tuning.wheelSetup,
        );
        const topOutStroke_m = solveUnloadedTopOutStroke(tuning);
        const deltaZwTopOut = kin.solveWheelTravelFromStroke(topOutStroke_m);
        solver.setState(dropHeight_m - deltaZwTopOut, 0, dropHeight_m, 0, 0);

        let minStroke_m = Infinity;
        let maxStroke_m = -Infinity;
        let prevEnergy = Infinity;
        let maxEnergyIncrease = 0;

        for (let step = 0; step < steps; step++) {
          const t_s = step * BASE_PHYSICS_DT_S;
          solver.stepRK4(t_s, BASE_PHYSICS_DT_S);

          const st = solver.getState();
          for (let j = 0; j < 4; j++) {
            if (!Number.isFinite(st[j]!)) {
              violations.push(
                `${platformId}/${damperVariantId} case#${cIdx} non-finite state[${j}] at t=${t_s.toFixed(3)}`,
              );
              break;
            }
          }

          const kEval = kin.solveFromWheelCompression(st[2]! - st[0]!, st[3]! - st[1]!, false);
          if (kEval.stroke_m < minStroke_m) minStroke_m = kEval.stroke_m;
          if (kEval.stroke_m > maxStroke_m) maxStroke_m = kEval.stroke_m;

          if (t_s > tImpact_s + 0.15) {
            const energy = solver.computeMechanicalEnergy_J(0);
            if (!Number.isFinite(energy)) {
              violations.push(
                `${platformId}/${damperVariantId} case#${cIdx} non-finite energy at t=${t_s.toFixed(3)}`,
              );
            } else {
              const inc = energy - prevEnergy;
              if (inc > maxEnergyIncrease) {
                maxEnergyIncrease = inc;
              }
              prevEnergy = energy;
            }
          }
        }

        const label = `${platformId}/${damperVariantId} case#${cIdx} (m=${tuning.riderMass_kg}, psi=${tuning.airPsi}, tok=${tuning.volumeTokens}, coil=${tuning.coilRate_lbIn}, lsc=${tuning.lscClicksOut}, hsc=${tuning.hscClicksOut}, lsr=${tuning.lsrClicksOut}, hbo=${tuning.hboPosition})`;
        if (minStroke_m < -0.005) {
          violations.push(`${label}: minStroke=${(minStroke_m * 1000).toFixed(3)} mm < -5 mm`);
        }
        if (maxStroke_m > model.maxStroke_m + 0.002) {
          violations.push(
            `${label}: maxStroke=${(maxStroke_m * 1000).toFixed(3)} mm > ${((model.maxStroke_m + 0.002) * 1000).toFixed(3)} mm`,
          );
        }
        if (maxEnergyIncrease > 0.05) {
          violations.push(
            `${label}: post-landing energy increased by ${maxEnergyIncrease.toFixed(4)} J`,
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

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
