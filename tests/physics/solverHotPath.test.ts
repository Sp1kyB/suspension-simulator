import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform } from '../../src/data/models';
import {
  createAirSpringModel,
  evaluateFrictionForce,
  evaluateTyreForce,
} from '../../src/physics/components';
import { smoothRamp } from '../../src/physics/components/damper';
import { SUSPENSION_MODELS, TYRE_CONTACT_EPS_M } from '../../src/physics/constants/oemSpecs';
import { createKinematicsAdapterForPlatform } from '../../src/physics/kinematics';
import { FullBikeSolver, QuarterBikeSolver, runTrailSimulation } from '../../src/physics/solvers';
import * as scenarios from '../../src/physics/tracks/scenarios';
import { PlaybackController } from '../../src/telemetry/playbackController';

vi.mock('../../src/physics/tracks/scenarios', async (importOriginal) => {
  const original = await importOriginal<typeof scenarios>();
  return { ...original, sampleTerrainInto: vi.fn(original.sampleTerrainInto) };
});

const PLATFORMS = ['fox38', 'floatX2', 'superDeluxeCoil'] as const;
const trail = { scenarioId: 'mixedEnduro', riderSpeed_mps: 7.5 } as const;

afterEach(() => vi.restoreAllMocks());

describe('ISS-015 / ISS-042 — solver hot path', () => {
  it.each(PLATFORMS)('%s: samples terrain at most once per distinct instant', (platformId) => {
    const terrain = vi.mocked(scenarios.sampleTerrainInto);
    terrain.mockClear();
    const evals = vi.spyOn(
      QuarterBikeSolver.prototype as unknown as { evalDerivatives: () => void },
      'evalDerivatives',
    );
    runTrailSimulation(getDefaultTuningForPlatform(platformId), trail);
    // An RK4 step has 4 stages but only 2 new instants: its midpoint and its end
    expect(evals.mock.calls.length).toBeGreaterThan(4 * 12_000);
    expect(terrain.mock.calls.length).toBeLessThanOrEqual(0.5 * evals.mock.calls.length + 3);
  });

  it('refreshes the reused terrain sample when the wheel setup changes the contact patch', () => {
    const tuning = getDefaultTuningForPlatform('floatX2');
    const solver = new QuarterBikeSolver(tuning, { trailConfig: trail });
    solver.setState(0, 0, 0, 0, 1.3);
    const terrain = vi.mocked(scenarios.sampleTerrainInto);
    solver.getAccelerationStats();
    terrain.mockClear();
    solver.getAccelerationStats();
    expect(terrain).not.toHaveBeenCalled();
    solver.patchTuning({ ...tuning, wheelSetup: 'mullet' });
    solver.getAccelerationStats();
    expect(terrain).toHaveBeenCalledTimes(1);
  });

  it.each(PLATFORMS)('%s: integrates without the allocating kinematics call', (platformId) => {
    const solver = new QuarterBikeSolver(getDefaultTuningForPlatform(platformId), {
      trailConfig: trail,
    });
    const allocating = vi.spyOn(solver.kinematics, 'solveFromWheelCompression');
    for (let i = 0; i < 100; i++) solver.stepRK4(i * 0.001, 0.001);
    expect(allocating).not.toHaveBeenCalled();
  });

  it('scratch kinematics equal the allocating API over and beyond the travel range', () => {
    for (const platformId of PLATFORMS) {
      for (const rigMode of ['inFrame', 'directBench'] as const) {
        const kin = createKinematicsAdapterForPlatform(platformId, rigMode, 'mullet');
        const out = { stroke_m: 0, shaftVel_mps: 0, motionRatio: 0, rockerAngle_rad: 0 };
        for (let zw_m = -0.05; zw_m < 0.25; zw_m += 0.0037) {
          kin.solveFromWheelCompressionInto(zw_m, 1.3, out);
          expect(out).toEqual(kin.solveFromWheelCompression(zw_m, 1.3, false));
        }
      }
    }
  });

  it('cheaper force evaluations match their defining formulas to rounding error', () => {
    const { endStops, spring, maxStroke_m } = SUSPENSION_MODELS.fox38;
    for (let v = -8; v <= 8; v += 0.0101) {
      const r = v / endStops.vBreakaway_mps;
      const friction_N =
        (endStops.sealDynamic_N +
          (endStops.sealBreakaway_N - endStops.sealDynamic_N) * Math.exp(-r * r) +
          endStops.bushingMu * 700) *
        Math.tanh(v / (endStops.vFric_mps * (1 + (endStops.bushingMu * 700) / endStops.sealBreakaway_N)));
      expect(Math.abs(evaluateFrictionForce(v, 700, endStops) - friction_N)).toBeLessThan(1e-10);
      expect(Math.abs(smoothRamp(v, 0.02) - 0.5 * (v + Math.hypot(v, 0.02)))).toBeLessThan(1e-14);
    }

    if (spring.type !== 'air') throw new Error('fox38 must have an air spring');
    const air = createAirSpringModel(spring, maxStroke_m, 95, 2);
    const g = spring.gammaDynamic;
    const sealedCharge = (v0_m3: number, a_m2: number) => v0_m3 + a_m2 * air.sEq_m;
    const pSeal_Pa =
      air.p0_Pa * (air.vTot0_m3 / (air.vTot0_m3 - air.aEff_m2 * air.sEq_m)) ** g;
    for (let s_m = 0.004; s_m < air.maxGasStroke_m; s_m += 0.0013) {
      const pPos_Pa =
        pSeal_Pa *
        (sealedCharge(air.vPos0_m3, -air.aPos_m2) / (air.vPos0_m3 - air.aPos_m2 * s_m)) ** g;
      const pNeg_Pa =
        pSeal_Pa *
        (sealedCharge(air.vNeg0_m3, air.aNeg_m2) / (air.vNeg0_m3 + air.aNeg_m2 * s_m)) ** g;
      const force_N = pPos_Pa * air.aPos_m2 - pNeg_Pa * air.aNeg_m2 - 101_325 * air.aEff_m2;
      expect(Math.abs(air.evaluate(s_m, 'dynamic') / force_N - 1)).toBeLessThan(1e-11);
    }
  });

  it('the tabulated air spring matches the gas law at every pressure, token and sag (#105)', () => {
    for (const platformId of ['fox38', 'floatX2'] as const) {
      const { spring, maxStroke_m } = SUSPENSION_MODELS[platformId];
      if (spring.type !== 'air') throw new Error(`${platformId} must have an air spring`);
      let worst = 0;
      for (const psi of [spring.minPsi, spring.maxPsi]) {
        for (const tokens of [spring.minTokens, spring.maxTokens]) {
          for (const anchor_m of [0, 0.0065, 0.3 * maxStroke_m]) {
            const air = createAirSpringModel(spring, maxStroke_m, psi, tokens, anchor_m);
            for (let s_m = -0.001; s_m < 1.02 * maxStroke_m; s_m += 1.37e-4) {
              const exact_N = air.evaluateWithGamma(s_m, spring.gammaDynamic);
              const error_N = Math.abs(air.evaluate(s_m, 'dynamic') - exact_N);
              worst = Math.max(worst, error_N / Math.max(1, Math.abs(exact_N)));
            }
          }
        }
      }
      expect(worst).toBeLessThan(1e-11);
    }
  });

  it('the firm-contact tyre shortcut matches the softplus law to rounding error (#105)', () => {
    for (let x = 17; x < 30; x += 0.0101) {
      const e = Math.exp(x);
      const exact_N = 8e4 * TYRE_CONTACT_EPS_M * Math.log1p(e) + (250 * e * 1.7) / (1 + e);
      const force_N = evaluateTyreForce(x * TYRE_CONTACT_EPS_M, 1.7, 8e4, 250);
      expect(Math.abs(force_N / exact_N - 1)).toBeLessThan(1e-14);
    }
  });

  it.each([
    ['an ordinary landing', 0],
    ['shaft speeds beyond the integrator cap', -40],
  ])('reading full-bike telemetry between steps never changes the ride: %s (#105)', (_, vB_mps) => {
    const setup = {
      front: getDefaultTuningForPlatform('fox38'),
      rear: getDefaultTuningForPlatform('floatX2'),
    };
    const [quiet, read] = [new FullBikeSolver(setup), new FullBikeSolver(setup)];
    for (const solver of [quiet, read]) {
      solver.initializeForDrop(0.3);
      const y = Array.from(solver.getState());
      y[6] = vB_mps;
      y[10] = vB_mps;
      solver.setState(y);
    }
    const chassis = {
      time_s: 0,
      frameHeave_m: 0,
      framePitch_rad: 0,
      riderHeave_m: 0,
      riderPitch_rad: 0,
      frameAccG: 0,
      riderAccG: 0,
    };
    for (let i = 0; i < 400; i++) {
      read.writeChassisSample(chassis);
      quiet.stepRK4(i * 0.001, 0.001);
      read.stepRK4(i * 0.001, 0.001);
      expect(Array.from(read.getState())).toEqual(Array.from(quiet.getState()));
    }
    expect(read.getRiderAccelerationStats()).toEqual(quiet.getRiderAccelerationStats());
  });

  it('playback updates one pivot set in place and matches the exact linkage', () => {
    const tuning = getDefaultTuningForPlatform('floatX2');
    const result = runTrailSimulation(tuning, trail);
    const controller = new PlaybackController();
    controller.ingestTrailRun({ ...result, tuning, trail });
    controller.scrubTo(1.5);
    const pose = controller.getFrameView().bikePose;
    const pivots = pose.rearPivots_mm!;
    const { horst } = pivots;
    const horstY_mm = horst.y;

    controller.tick(1 / 60);
    expect(pose.rearPivots_mm).toBe(pivots);
    expect(pose.rearPivots_mm!.horst).toBe(horst);
    expect(horst.y).not.toBe(horstY_mm);
    const kin = createKinematicsAdapterForPlatform('floatX2', 'inFrame', '29er');
    const exact = kin.solveFromStroke(pose.rearStroke_m).pivots2D_mm!;
    expect(Math.abs(horst.y - exact.horst.y)).toBeLessThan(1e-3);
  });
});
