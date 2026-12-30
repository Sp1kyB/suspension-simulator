import { describe, expect, it } from 'vitest';
import { evaluateEndStopForce, solveSagStroke_m } from '../../src/physics/components';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  computeSprungMass_kg,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  LiveSimulationStepper,
  QuarterBikeSolver,
  allocateTelemetrySlab,
  solveStaticSag,
} from '../../src/physics/solvers';

describe('ISS-032 — live shaker frequency changes keep the stroke continuous', () => {
  for (const platformId of ['fox38', 'floatX2'] as const) {
    it(`${platformId}: 3.5 -> 3.6 Hz at 10.1 s and a full 0.5-15 Hz sweep never jump the shaft`, () => {
      const tuning = getDefaultTuningForPlatform(platformId, 75);
      const amplitude_m = 0.015;
      const dyno = (frequency_Hz: number) => ({
        frequency_Hz,
        amplitude_m,
        midStrokeBiasFraction: 0.4,
      });
      const stepper = new LiveSimulationStepper('liveDyno', tuning, undefined, dyno(3.5));
      const stroke_m = () => stepper.getLatestSample().stroke_m;

      const patchTo = (frequency_Hz: number) => {
        const before = stroke_m();
        stepper.patchParams(tuning, dyno(frequency_Hz));
        // The patch itself takes no time, so the shaft may not move at all
        expect(stroke_m(), `${frequency_Hz} Hz patch`).toBeCloseTo(before, 12);
        stepper.advance(0.001);
        // One tick later it has moved no further than its peak speed allows
        const reach_m = 2 * Math.PI * frequency_Hz * amplitude_m * 0.001;
        expect(Math.abs(stroke_m() - before), `${frequency_Hz} Hz tick`).toBeLessThanOrEqual(
          reach_m * 1.0001,
        );
      };

      for (let i = 0; i < 10_100; i++) stepper.advance(0.001);
      patchTo(3.6);
      for (let f = 0.5; f <= 15; f += 0.1) {
        patchTo(f);
        stepper.advance(0.037);
      }
    });
  }

  it('still follows A * sin(2 * pi * f * t) at a constant frequency', () => {
    const tuning = getDefaultTuningForPlatform('fox38', 75);
    const stepper = new LiveSimulationStepper('liveDyno', tuning);
    const s0 = 0.4 * SUSPENSION_MODELS.fox38.maxStroke_m;
    const w = 2 * Math.PI * 3.5;
    for (let i = 0; i < 400; i++) {
      stepper.advance(0.025);
      const { time_s, stroke_m, shaftVel_mps } = stepper.getLatestSample();
      expect(stroke_m).toBeCloseTo(s0 + 0.015 * Math.sin(w * time_s), 9);
      expect(shaftVel_mps).toBeCloseTo(w * 0.015 * Math.cos(w * time_s), 7);
    }
  });
});

describe('ISS-039 — telemetry fails loudly on a non-finite state', () => {
  const tuning = getDefaultTuningForPlatform('fox38', 75);
  const states: readonly (readonly [string, readonly [number, number, number, number]])[] = [
    ['z_s', [NaN, 0, 0, 0]],
    ['v_s', [0, Infinity, 0, 0]],
    ['z_u', [0, 0, NaN, 0]],
    ['v_u', [0, 0, 0, -Infinity]],
  ];

  for (const [name, state] of states) {
    it(`throws from both telemetry writers when ${name} is non-finite`, () => {
      const stepper = new LiveSimulationStepper('liveDrop', tuning);
      const sample = { ...stepper.getLatestSample() };
      const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
      solver.setState(...state);
      expect(() => solver.writeTelemetrySample(sample)).toThrow(/Non-finite/);
      expect(() => solver.writeIntoSlab(allocateTelemetrySlab(1, 500, 0), 0)).toThrow(/Non-finite/);
    });
  }
});

describe('ISS-058 — static solver uses the same end stop as the dynamic solver past S_max', () => {
  for (const platformId of ['fox38', 'floatX2', 'superDeluxeCoil'] as const) {
    it(`${platformId}: over-stroke equilibrium includes the solid backstop`, () => {
      const { end, endStops, maxStroke_m } = SUSPENSION_MODELS[platformId];
      const base = getDefaultTuningForPlatform(platformId, 75);

      // Constant inward load balanced by the end stop exactly 1 mm past S_max
      const target_m = maxStroke_m + 0.001;
      const weight_N = computeSprungMass_kg(end, 75) * GRAVITY_MPS2;
      const bench = { ...base, rigMode: 'directBench' as const };
      const load_N = weight_N - evaluateEndStopForce(target_m, 0, endStops, maxStroke_m);
      expect(solveSagStroke_m(bench, () => load_N)).toBeCloseTo(target_m, 9);

      // A crushing rider mass drives static sag itself past S_max; the shaft must still balance it
      const crushed = { ...base, riderMass_kg: end === 'front' ? 1500 : 3000 };
      const sag = solveStaticSag(crushed);
      expect(sag.staticSag_m).toBeGreaterThan(maxStroke_m);
      expect(sag.staticSag_m).toBeLessThan(maxStroke_m + 0.002);
      const solver = new QuarterBikeSolver(crushed);
      const dynamic = solver.shaftPort.evaluateShaftForces(sag.staticSag_m, 0, 0);
      const required_N =
        sag.motionRatioAtSag * computeSprungMass_kg(end, crushed.riderMass_kg) * GRAVITY_MPS2;
      expect(sag.eqShaftForce_N / required_N).toBeCloseTo(1, 6);
      expect(dynamic.total_N / required_N).toBeCloseTo(1, 6);
    });
  }
});
