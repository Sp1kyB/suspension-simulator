import { describe, expect, it } from 'vitest';
import {
  DIMPLE_BLEND_HALF_WIDTH_M,
  createAirSpringModel,
  evaluateAirSpringForce,
} from '../../src/physics/components/airSpring';
import {
  createCoilSpringModel,
  createHboModel,
  evaluateCoilSpringForce,
  evaluateHboForce,
} from '../../src/physics/components/coilSpring';
import {
  TOP_OUT_BACKSTOP_START_M,
  evaluateEndStopForce,
} from '../../src/physics/components/endStopsAndFriction';
import {
  GRAVITY_MPS2,
  N_PER_M_PER_LB_IN,
  PA_PER_PSI,
  SUSPENSION_MODELS,
  computeSprungMass_kg,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  createForkKinematicsAdapter,
  createRearHorstLinkKinematicsAdapter,
} from '../../src/physics/kinematics';
import { solveStaticSag, solveUnloadedTopOutStroke } from '../../src/physics/solvers';
import type { AirSpringSpec, CoilSpringSpec, HboPosition } from '../../src/types/contracts';

const fox38 = SUSPENSION_MODELS.fox38;
const fox38Air = fox38.spring as AirSpringSpec;
const floatX2 = SUSPENSION_MODELS.floatX2;
const floatX2Air = floatX2.spring as AirSpringSpec;
const superDeluxe = SUSPENSION_MODELS.superDeluxeCoil;
const superDeluxeCoil = superDeluxe.spring as CoilSpringSpec;
const rc2tHbo = superDeluxe.dampers.rc2t!.hbo!;

describe('M2-03: EVOL Air Spring', () => {
  it('matches OEM static sag targets isothermally (gamma=1.0) at 75 kg', () => {
    // Fox 38: 89 PSI, 2 tokens -> ~20.0% sag (~34.0 mm) with the 195 cc base volume (#97)
    const forkModel = createAirSpringModel(fox38Air, fox38.maxStroke_m, 89, 2);
    const forkKin = createForkKinematicsAdapter('29er');
    const mSf = computeSprungMass_kg('front', 75.0, '29er');
    const targetForkShaftN = mSf * GRAVITY_MPS2 * forkKin.sinHta;
    const forkSagStroke_m = 0.2 * fox38.maxStroke_m;
    const fForkAtSag = forkModel.evaluate(forkSagStroke_m, 'static');
    expect(Math.abs(fForkAtSag - targetForkShaftN) / targetForkShaftN).toBeLessThan(0.05);

    // Float X2: 185 PSI, 1 token -> ~29.7% sag (~19.3 mm)
    const x2Model = createAirSpringModel(floatX2Air, floatX2.maxStroke_m, 185, 1);
    const rearKin = createRearHorstLinkKinematicsAdapter('29er');
    const mSr = computeSprungMass_kg('rear', 75.0, '29er');
    const x2SagStroke_m = 0.297 * floatX2.maxStroke_m;
    const lrAtSag = rearKin.solveFromStroke(x2SagStroke_m, 0, false).motionRatio;
    const targetX2ShaftN = mSr * GRAVITY_MPS2 * lrAtSag;
    const fX2AtSag = x2Model.evaluate(x2SagStroke_m, 'static');
    expect(Math.abs(fX2AtSag - targetX2ShaftN) / targetX2ShaftN).toBeLessThan(0.05);
  });

  it('matches gauge pressure * effective area at s = 0', () => {
    const m = createAirSpringModel(fox38Air, fox38.maxStroke_m, 89, 2);
    const expected = 89 * PA_PER_PSI * (fox38Air.posArea_mm2 - fox38Air.negArea_mm2) * 1e-6;
    expect(m.evaluate(0, 'static')).toBeCloseTo(expected, 6);
    expect(m.evaluate(0, 'dynamic')).toBeCloseTo(expected, 6);
  });

  it('is C^0 and C^1 continuous across the transfer-port dimple s_eq', () => {
    for (const { id, spring, maxStroke_m } of [fox38, floatX2]) {
      const spec = spring as AirSpringSpec;
      // Charged at top-out, and at a typical sag stroke where the two port states differ most
      for (const anchor_m of [0, 0.2 * maxStroke_m]) {
        const m = createAirSpringModel(
          spec,
          maxStroke_m,
          spec.defaultPsi75kg,
          spec.defaultTokens,
          anchor_m,
        );
        const force = (s: number) => m.evaluate(s, 'dynamic');
        const h = 1e-7;
        const stiffness = (s: number) => (force(s + h) - force(s - h)) / (2 * h);
        const lo = m.sEq_m - DIMPLE_BLEND_HALF_WIDTH_M;
        const hi = m.sEq_m + DIMPLE_BLEND_HALF_WIDTH_M;
        // Stiffness step that the blend has to spread out when the port seals
        const step_N_m = stiffness(hi + 1e-4) - stiffness(lo - 1e-4);
        expect(step_N_m, id).toBeGreaterThan(10_000);

        // Across any 2 um interval, force and stiffness may change only by a sliver of that step.
        // An unsmoothed port has the whole step inside the interval centred on s_eq.
        const d = 1e-6;
        for (let i = -60; i <= 60; i++) {
          const s = m.sEq_m + i * 1e-5;
          const label = `${id} anchor ${anchor_m} at ${i * 10} um`;
          expect(Math.abs(force(s + d) - force(s - d)), label).toBeLessThan(0.25);
          expect(Math.abs(stiffness(s + d) - stiffness(s - d)), label).toBeLessThan(0.1 * step_N_m);
        }
      }
    }
  });

  it('produces higher force for polytropic (gamma=1.30) than isothermal (gamma=1.0) in mid/deep stroke', () => {
    const m = createAirSpringModel(fox38Air, fox38.maxStroke_m, 89, 2);
    for (const frac of [0.25, 0.5, 0.75, 0.95]) {
      const s = frac * fox38.maxStroke_m;
      expect(m.evaluate(s, 'dynamic')).toBeGreaterThan(m.evaluate(s, 'static'));
    }
  });

  it('increases monotonically with PSI and volume tokens at deep stroke', () => {
    const sDeep = 0.9 * fox38.maxStroke_m;

    let prevPsiForce = -Infinity;
    for (let psi = 50; psi <= 140; psi += 15) {
      const f = evaluateAirSpringForce(sDeep, psi, 2, fox38.maxStroke_m, fox38Air, fox38Air.gammaDynamic);
      expect(f).toBeGreaterThan(prevPsiForce);
      prevPsiForce = f;
    }

    let prevTokForce = -Infinity;
    for (let tok = 0; tok <= 5; tok++) {
      const f = evaluateAirSpringForce(sDeep, 89, tok, fox38.maxStroke_m, fox38Air, fox38Air.gammaDynamic);
      expect(f).toBeGreaterThan(prevTokForce);
      prevTokForce = f;
    }
  });

  it('cycles dynamically at gamma = 1.3 on both air springs (#93)', () => {
    for (const spec of [fox38Air, floatX2Air]) {
      expect(spec.gammaStatic).toBe(1.0);
      expect(spec.gammaDynamic).toBe(1.3);
    }
  });

  it('keeps the positive chamber below 10:1 compression at full stroke with every spacer fitted (#97)', () => {
    // Fox permits 5 spacers in the Fox 38, so that setup must leave usable air at full stroke.
    // The limit sits above the Float X2 with its 4 spacers (7.9:1) and below what an estimate with
    // almost no air left gives: 190 cc on the Fox 38 is 11:1 and the old 182 cc was 26:1.
    for (const { id, spring, maxStroke_m } of [fox38, floatX2]) {
      const spec = spring as AirSpringSpec;
      const start_cc = spec.basePosVolume_cc - spec.maxTokens * spec.tokenVolume_cc;
      const swept_cc = spec.posArea_mm2 * maxStroke_m; // mm^2 * m = cc
      const left_cc = start_cc - swept_cc;
      expect(left_cc, id).toBeGreaterThan(0);
      expect(start_cc / left_cc, id).toBeLessThan(10);
    }
  });

  it('remains strictly finite and safely clamped at s < 0, s = 0, and s > S_max', () => {
    const m = createAirSpringModel(floatX2Air, floatX2.maxStroke_m, 300, 4);
    for (const s of [-0.01, -0.001, 0, floatX2.maxStroke_m, floatX2.maxStroke_m + 0.02]) {
      const fStat = m.evaluate(s, 'static');
      const fDyn = m.evaluate(s, 'dynamic');
      expect(Number.isFinite(fStat)).toBe(true);
      expect(Number.isFinite(fDyn)).toBe(true);
      expect(fStat).toBeGreaterThan(0);
      expect(fDyn).toBeGreaterThan(0);
    }
    // The gas keeps compressing past full travel (#165) and is held only from 1.05 * S_max
    const clamp_m = 1.05 * floatX2.maxStroke_m;
    expect(m.evaluate(0.998 * floatX2.maxStroke_m, 'dynamic')).toBeGreaterThan(
      m.evaluate(0.993 * floatX2.maxStroke_m, 'dynamic'),
    );
    expect(m.evaluate(floatX2.maxStroke_m + 0.002, 'dynamic')).toBeGreaterThan(
      m.evaluate(floatX2.maxStroke_m, 'dynamic'),
    );
    expect(m.evaluate(floatX2.maxStroke_m + 0.05, 'dynamic')).toBe(m.evaluate(clamp_m, 'dynamic'));
  });
});

describe('M2-03: Coil Spring & 5-Position HBO', () => {
  // 200 PSI gauge on a 12.7 mm shaft (#162) = 174.7 N, written out so a changed constant is caught
  const GAS_N = 200 * PA_PER_PSI * Math.PI * 0.00635 ** 2;

  it('follows Hooke law with 1.0 mm/turn preload collar plus the constant reservoir gas force', () => {
    const model = createCoilSpringModel(superDeluxeCoil, 350, 2.0);
    const k = 350 * N_PER_M_PER_LB_IN;
    expect(model.evaluate(0)).toBeCloseTo(k * 0.002 + GAS_N, 6);
    expect(model.evaluate(0.02)).toBeCloseTo(k * 0.022 + GAS_N, 6);
    expect(evaluateCoilSpringForce(0.03, 500, 4.0, superDeluxeCoil)).toBeCloseTo(
      500 * N_PER_M_PER_LB_IN * 0.034 + GAS_N,
      6,
    );
    // Past the preload the coil is loose and never pulls in tension; only the gas still pushes
    expect(model.evaluate(-0.005)).toBeCloseTo(GAS_N, 6);
    expect(evaluateCoilSpringForce(-0.005, 350, 2.0, superDeluxeCoil)).toBe(model.evaluate(-0.005));
  });

  it('stores exactly the work done by the coil and gas force, including below top-out (#94)', () => {
    const model = createCoilSpringModel(superDeluxeCoil, 350, 2.0);
    expect(model.evaluatePotentialEnergy(0)).toBe(0);
    const h = 1e-6;
    // Starts past the 2 mm preload, where only the gas pushes
    for (let s = -0.0045; s < superDeluxe.maxStroke_m + 0.002; s += 0.00023) {
      const slope =
        (model.evaluatePotentialEnergy(s + h) - model.evaluatePotentialEnergy(s - h)) / (2 * h);
      expect(Math.abs(slope - model.evaluate(s)), `at ${s}`).toBeLessThan(0.1);
    }
  });

  it('gas force lowers stock coil sag to about 26.3% and rests on the top-out pad when unloaded (#94)', () => {
    const tuning = getDefaultTuningForPlatform('superDeluxeCoil', 75);
    expect(solveStaticSag(tuning).staticSagPct).toBeCloseTo(26.3, 1);

    const topOut_m = solveUnloadedTopOutStroke(tuning);
    expect(topOut_m).toBeLessThan(0);
    expect(topOut_m).toBeGreaterThan(TOP_OUT_BACKSTOP_START_M);
    const residual_N =
      evaluateCoilSpringForce(topOut_m, tuning.coilRate_lbIn, tuning.coilPreloadTurns, superDeluxeCoil) +
      evaluateEndStopForce(topOut_m, 0, superDeluxe.endStops, superDeluxe.maxStroke_m);
    expect(residual_N).toBeCloseTo(0, 6);
  });

  it('activates HBO strictly in final 20% stroke during compression and scales monotonically across Pos 1..5', () => {
    const onset = rc2tHbo.onsetFraction * superDeluxe.maxStroke_m; // 0.052 m

    for (let pos = 1 as HboPosition; pos <= 5; pos = (pos + 1) as HboPosition) {
      const hbo = createHboModel(rc2tHbo, superDeluxe.maxStroke_m, pos);
      expect(hbo.evaluate(0.0, 1.0)).toBe(0);
      expect(hbo.evaluate(0.04, 2.0)).toBe(0);
      expect(hbo.evaluate(onset, 2.0)).toBe(0);
      // Zero during rebound even deep inside HBO zone
      expect(hbo.evaluate(0.06, -0.5)).toBe(0);
      expect(hbo.evaluate(0.06, 0.0)).toBe(0);
      // Positive quadratic ramp inside final 20%
      const fHalf = hbo.evaluate(onset + 0.5 * rc2tHbo.activeLength_m, 1.0);
      const fFull = hbo.evaluate(onset + rc2tHbo.activeLength_m, 1.0);
      expect(fFull).toBeCloseTo(4 * fHalf, 6);
    }

    // Strictly increasing across positions 1..5
    let prev = 0;
    for (let pos = 1 as HboPosition; pos <= 5; pos = (pos + 1) as HboPosition) {
      const f = evaluateHboForce(0.062, 1.5, superDeluxe.maxStroke_m, pos, rc2tHbo);
      expect(f).toBeGreaterThan(prev);
      prev = f;
    }

    // Null HBO spec returns 0
    expect(evaluateHboForce(0.062, 1.5, superDeluxe.maxStroke_m, 5, null)).toBe(0);
  });
});

describe('ISS-008 — dynamic air charge anchored at static sag', () => {
  // Anchors inside the open-port zone, inside the ±0.5 mm blend, and with the port sealed
  const anchors_m = [0, 0.001, 0.0028, 0.0033, 0.0193, 0.045];

  it('matches the isothermal force at the anchor and is stiffer than isothermal beyond it', () => {
    for (const model of [fox38, floatX2]) {
      const spec = model.spring as AirSpringSpec;
      for (const anchor_m of anchors_m) {
        const m = createAirSpringModel(spec, model.maxStroke_m, spec.defaultPsi75kg, 1, anchor_m);
        const label = `${model.id} @ ${anchor_m}`;
        expect(m.evaluate(anchor_m, 'dynamic') - m.evaluate(anchor_m, 'static'), label).toBeCloseTo(0, 6);
        const deep_m = anchor_m + 0.015;
        expect(m.evaluate(deep_m, 'dynamic'), label).toBeGreaterThan(m.evaluate(deep_m, 'static'));
      }
    }
  });

  it('stores exactly the work done by the anchored force over the whole stroke', () => {
    for (const model of [fox38, floatX2]) {
      const spec = model.spring as AirSpringSpec;
      const m = createAirSpringModel(spec, model.maxStroke_m, spec.defaultPsi75kg, 1, 0.02);
      const h = 1e-6;
      for (let s = -0.002; s < model.maxStroke_m + 0.002; s += 0.00023) {
        for (const mode of ['static', 'dynamic'] as const) {
          const slope =
            (m.evaluatePotentialEnergy(s + h, mode) - m.evaluatePotentialEnergy(s - h, mode)) / (2 * h);
          expect(Math.abs(slope - m.evaluate(s, mode)), `${model.id} ${mode} ${s}`).toBeLessThan(0.1);
        }
      }
    }
  });
});
