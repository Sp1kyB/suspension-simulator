import { describe, expect, it } from 'vitest';
import {
  createDamperModel,
  resolveDamperCoefficients,
} from '../../src/physics/components/damper';
import {
  evaluateBottomOutForce,
  evaluateEndStopForce,
  evaluateFrictionForce,
  evaluateTopOutForce,
} from '../../src/physics/components/endStopsAndFriction';
import { createSuspensionShaftPort } from '../../src/physics/components/shaftPort';
import {
  evaluateTyreForce,
  solveStaticTyreDeflection,
} from '../../src/physics/components/tyreContact';
import {
  SUSPENSION_MODELS,
  TYRE_CONTACT_EPS_M,
  getDefaultTuningForPlatform,
  recommendReboundClicksOut,
} from '../../src/physics/constants/oemSpecs';

describe('M2-04: Dual-Slope Hydraulic Damper', () => {
  it('is strictly zero-anchored at v = 0 and sign-consistent across all 4 damper variants', () => {
    const configs = [
      ['fox38', 'grip2'],
      ['fox38', 'gripX2'],
      ['floatX2', 'floatX2TwinTube'],
      ['superDeluxeCoil', 'rc2t'],
    ] as const;

    for (const [platformId, variantId] of configs) {
      const tuning = getDefaultTuningForPlatform(platformId, 75, variantId);
      const spec = SUSPENSION_MODELS[platformId].dampers[variantId]!;
      const model = createDamperModel(spec, tuning);

      expect(model.evaluate(0)).toBe(0);
      expect(model.evaluate(0.01)).toBeGreaterThan(0);
      expect(model.evaluate(2.0)).toBeGreaterThan(model.evaluate(0.01));
      expect(model.evaluate(-0.01)).toBeLessThan(0);
      expect(model.evaluate(-2.0)).toBeLessThan(model.evaluate(-0.01));
      // Smooth transition across origin
      expect(Math.abs(model.evaluate(1e-6) - model.evaluate(-1e-6))).toBeLessThan(0.05);
    }
  });

  it('exhibits stronger LSC-to-HSC bleed cross-talk on GRIP2 (0.18) than GRIP X2 (0.05)', () => {
    const grip2Spec = SUSPENSION_MODELS.fox38.dampers.grip2!;
    const gripX2Spec = SUSPENSION_MODELS.fox38.dampers.gripX2!;

    const g2Open = resolveDamperCoefficients(grip2Spec, {
      lscClicksOut: grip2Spec.lsc.maxClicksOut,
      hscClicksOut: 4,
      lsrClicksOut: 8,
      hsrClicksOut: 6,
    });
    const g2Closed = resolveDamperCoefficients(grip2Spec, {
      lscClicksOut: 0,
      hscClicksOut: 4,
      lsrClicksOut: 8,
      hsrClicksOut: 6,
    });
    const gx2Open = resolveDamperCoefficients(gripX2Spec, {
      lscClicksOut: gripX2Spec.lsc.maxClicksOut,
      hscClicksOut: 4,
      lsrClicksOut: 7,
      hsrClicksOut: 6,
    });
    const gx2Closed = resolveDamperCoefficients(gripX2Spec, {
      lscClicksOut: 0,
      hscClicksOut: 4,
      lsrClicksOut: 7,
      hsrClicksOut: 6,
    });

    const g2Ratio = g2Closed.cHscEff_Ns_m / g2Open.cHscEff_Ns_m;
    const gx2Ratio = gx2Closed.cHscEff_Ns_m / gx2Open.cHscEff_Ns_m;

    expect(g2Ratio).toBeCloseTo(1.18, 6);
    expect(gx2Ratio).toBeCloseTo(1.05, 6);
    expect(g2Ratio).toBeGreaterThan(gx2Ratio);
  });

  it('keeps RockShox Super Deluxe RC2T HSR invariant to hsrClicksOut (fixed factory shim)', () => {
    const rc2tSpec = SUSPENSION_MODELS.superDeluxeCoil.dampers.rc2t!;
    const a = createDamperModel(rc2tSpec, {
      lscClicksOut: 2,
      hscClicksOut: 2,
      lsrClicksOut: 10,
      hsrClicksOut: 0,
    });
    const b = createDamperModel(rc2tSpec, {
      lscClicksOut: 2,
      hscClicksOut: 2,
      lsrClicksOut: 10,
      hsrClicksOut: 8,
    });

    expect(a.coeffs.cHsr_Ns_m).toBe(1650);
    expect(b.coeffs.cHsr_Ns_m).toBe(1650);
    expect(a.evaluate(-1.5)).toBe(b.evaluate(-1.5));
  });
});

describe('M2-04: End-Stop Bumpers & Stribeck / Bushing Friction', () => {
  it('keeps MCU bumpers inactive in mid-stroke and strictly non-adhesive', () => {
    const spec = SUSPENSION_MODELS.fox38.endStops;
    expect(evaluateEndStopForce(0.0, 0.0, spec)).toBe(0);
    expect(evaluateEndStopForce(0.08, 2.0, spec)).toBe(0);
    expect(evaluateEndStopForce(spec.bottomOutStart_m, 2.0, spec)).toBe(0);

    // Compression into bottom-out bumper resists compression (+N)
    const fBo = evaluateBottomOutForce(spec.bottomOutStart_m + 0.01, 1.5, spec);
    expect(fBo).toBeGreaterThan(0);
    // Rebounding out of bottom-out bumper never pulls negatively
    const fBoReb = evaluateBottomOutForce(spec.bottomOutStart_m + 0.002, -5.0, spec);
    expect(fBoReb).toBeGreaterThanOrEqual(0);

    // Extension into top-out bumper opposes extension (-N)
    const fTo = evaluateTopOutForce(-0.002, -1.0, spec);
    expect(fTo).toBeLessThan(0);
    expect(evaluateTopOutForce(-0.002, 5.0, spec)).toBeLessThanOrEqual(0);
  });

  it('produces regularised Stribeck stiction and fork bushing normal drag', () => {
    const forkSpec = SUSPENSION_MODELS.fox38.endStops;
    const rearSpec = SUSPENSION_MODELS.floatX2.endStops;

    expect(evaluateFrictionForce(0, 1000, forkSpec)).toBe(0);

    // Low speed just past tanh saturation approaches breakaway stiction (> dynamic seal force)
    const fLow = evaluateFrictionForce(0.008, 0, forkSpec);
    const fHigh = evaluateFrictionForce(0.5, 0, forkSpec);
    expect(fLow).toBeGreaterThan(forkSpec.sealDynamic_N);
    expect(fLow).toBeGreaterThan(fHigh);
    expect(fHigh).toBeCloseTo(forkSpec.sealDynamic_N, 2);

    // Fork bushing drag scales with normal load (mu_b = 0.05)
    const fWithLoad = evaluateFrictionForce(0.5, 1000, forkSpec);
    expect(fWithLoad - fHigh).toBeCloseTo(50, 2);

    // Rear shock has zero bushing normal drag
    expect(evaluateFrictionForce(0.5, 1000, rearSpec)).toBeCloseTo(
      evaluateFrictionForce(0.5, 0, rearSpec),
      6,
    );
  });
});

describe('M2-04: Unilateral Softplus Tyre Contact', () => {
  it('returns exact zero when airborne and zero adhesive suction on rapid rebound liftoff', () => {
    const kT = 85_000;
    const cT = 165;

    // Airborne beyond -4 * eps
    expect(evaluateTyreForce(-4.01 * TYRE_CONTACT_EPS_M, 5.0, kT, cT)).toBe(0);
    expect(evaluateTyreForce(-0.05, 10.0, kT, cT)).toBe(0);

    // Fast liftoff while slightly compressed must never pull downward (< 0)
    expect(evaluateTyreForce(0.001, -5.0, kT, cT)).toBe(0);
    expect(evaluateTyreForce(0.005, -10.0, kT, cT)).toBe(0);

    // Normal loaded compression
    expect(evaluateTyreForce(0.01, 0, kT, cT)).toBeCloseTo(850, 1);

    // Static deflection inversion matches target weight
    const targetLoad = 400;
    const dStat = solveStaticTyreDeflection(targetLoad, kT);
    expect(evaluateTyreForce(dStat, 0, kT, cT)).toBeCloseTo(targetLoad, 6);
  });

  it('wires all forces cleanly through SuspensionShaftPort', () => {
    const tuning = getDefaultTuningForPlatform('superDeluxeCoil', 75);
    const port = createSuspensionShaftPort(tuning, 'dynamic');
    const b = port.evaluateShaftForces(0.06, 1.0, 0);
    expect(b.spring_N).toBeGreaterThan(0);
    expect(b.endStop_N).toBeGreaterThan(0);
    expect(b.damper_N).toBeGreaterThan(0);
    expect(b.hbo_N).toBeGreaterThan(0);
    expect(b.friction_N).toBeGreaterThan(0);
    expect(b.total_N).toBeCloseTo(
      b.spring_N + b.endStop_N + b.damper_N + b.hbo_N + b.friction_N,
      8,
    );
  });
});

describe('ISS-012 — damper adjusters pass through every Table C anchor', () => {
  // [open, base, closed] in N*s/m, transcribed from implementation_plan.md Table C
  const tableC = [
    ['fox38', 'grip2', [220, 400, 780], [140, 230, 420], [384, 704, 1280], [168, 280, 490]],
    ['fox38', 'gripX2', [180, 440, 920], [125, 285, 540], [368, 736, 1320], [161, 266, 504]],
    ['floatX2', 'floatX2TwinTube', [1900, 3100, 10_000], [850, 1450, 2800], [3800, 6800, 12_500], [1030, 1050, 1800]],
    ['superDeluxeCoil', 'rc2t', [2200, 3400, 5400], [800, 1250, 2200], [3600, 7000, 13_000], null],
  ] as const;

  for (const [platformId, variantId, lsc, hsc, lsr, hsr] of tableC) {
    it(`${platformId}/${variantId}: open, base and closed clicks, monotonic in between`, () => {
      const spec = SUSPENSION_MODELS[platformId].dampers[variantId]!;
      const base = getDefaultTuningForPlatform(platformId, 75, variantId);
      const channels = [
        ['lscClicksOut', 'cLsc_Ns_m', spec.lsc, lsc],
        ['hscClicksOut', 'cHsc_Ns_m', spec.hsc, hsc],
        ['lsrClicksOut', 'cLsr_Ns_m', spec.lsr, lsr],
        ['hsrClicksOut', 'cHsr_Ns_m', spec.hsr, hsr],
      ] as const;
      for (const [dialKey, coeffKey, dial, expected] of channels) {
        if (!dial || !expected) continue;
        const at = (clicks: number) =>
          resolveDamperCoefficients(spec, { ...base, [dialKey]: clicks })[coeffKey];
        expect(at(dial.maxClicksOut), `${dialKey} open`).toBeCloseTo(expected[0], 6);
        expect(at(dial.defaultClicksOut), `${dialKey} base`).toBeCloseTo(expected[1], 6);
        expect(at(0), `${dialKey} closed`).toBeCloseTo(expected[2], 6);
        for (let c = 1; c <= dial.maxClicksOut; c++) {
          expect(at(c - 1), `${dialKey} ${c}`).toBeGreaterThan(at(c));
        }
      }
    });
  }
});

describe('#87 — Fox 38 GRIP2 rebound base clicks', () => {
  const spec = SUSPENSION_MODELS.fox38.dampers.grip2!;

  it('defaults to LSR 6 and HSR 5 clicks out, and leaves GRIP X2 at 7 and 6', () => {
    const grip2 = getDefaultTuningForPlatform('fox38', 75, 'grip2');
    expect([grip2.lsrClicksOut, grip2.hsrClicksOut]).toEqual([6, 5]);
    const gripX2 = getDefaultTuningForPlatform('fox38', 75, 'gripX2');
    expect([gripX2.lsrClicksOut, gripX2.hsrClicksOut]).toEqual([7, 6]);
    expect(recommendReboundClicksOut('fox38', 'grip2', 75)).toBe(6);
    expect(recommendReboundClicksOut('fox38', 'gripX2', 75)).toBe(7);
  });

  it('damps at the stock setting with the base coefficients and the same rebound knee', () => {
    const c = resolveDamperCoefficients(spec, getDefaultTuningForPlatform('fox38', 75, 'grip2'));
    expect(c.cLsc_Ns_m).toBeCloseTo(400, 6);
    expect(c.cHsc_Ns_m).toBeCloseTo(230, 6);
    expect(c.cLsr_Ns_m).toBeCloseTo(704, 6);
    expect(c.cHsr_Ns_m).toBeCloseTo(280, 6);
    expect(c.vKneeR_mps).toBeCloseTo(0.3125, 12);
  });
});
