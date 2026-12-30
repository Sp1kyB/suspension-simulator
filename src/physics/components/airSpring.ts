/**
 * EVOL Dual-Chamber Polytropic / Isothermal Air Spring + Volume Spacers (M2-03)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5A
 */

import type { AirSpringSpec } from '../../types/contracts';
import {
  AIR_STROKE_CLAMP_FRACTION,
  ATMOSPHERIC_PRESSURE_PA,
  M2_PER_MM2,
  M3_PER_CC,
  M_PER_MM,
  PA_PER_PSI,
} from '../constants/oemSpecs';

/** Half-width of the cubic smoothstep transfer-port dimple blend [m] (±0.5 mm). */
export const DIMPLE_BLEND_HALF_WIDTH_M = 0.0005;

const MIN_VOLUME_M3 = 1e-12;

export type AirGammaMode = 'static' | 'dynamic';

export interface AirSpringModel {
  readonly spec: AirSpringSpec;
  readonly maxStroke_m: number;
  readonly maxGasStroke_m: number;
  readonly p0_Pa: number;
  readonly vPos0_m3: number;
  readonly vNeg0_m3: number;
  readonly vTot0_m3: number;
  readonly aPos_m2: number;
  readonly aNeg_m2: number;
  readonly aEff_m2: number;
  readonly sEq_m: number;
  /** Zero-allocation evaluation using isothermal (static) or polytropic (dynamic) exponent. */
  evaluate(stroke_m: number, gammaMode: AirGammaMode): number;
  /** Zero-allocation evaluation using an explicit thermodynamic exponent gamma. */
  evaluateWithGamma(stroke_m: number, gamma: number): number;
  /** Stored elastic potential energy relative to s = 0 [J] (for energy-conservation audits). */
  evaluatePotentialEnergy(stroke_m: number, gammaMode: AirGammaMode): number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Evaluate EVOL dual-chamber air spring axial force [N] (+F resists compression).
 * Pre-validates positive chamber volume against volume-spacer over-fill and clamps
 * gas-law stroke to [0, 0.992 * maxStroke_m] to prevent zero-volume singularities.
 */
function evalAirForceCore(
  stroke_m: number,
  maxGasStroke_m: number,
  p0_Pa: number,
  vPos0_m3: number,
  vNeg0_m3: number,
  vTot0_m3: number,
  aPos_m2: number,
  aNeg_m2: number,
  aEff_m2: number,
  sEq_m: number,
  pEq_Pa: number,
  vPosEq_m3: number,
  vNegEq_m3: number,
  gamma: number,
): number {
  const sG = clamp(stroke_m, 0, maxGasStroke_m);
  const lo = sEq_m - DIMPLE_BLEND_HALF_WIDTH_M;
  const hi = sEq_m + DIMPLE_BLEND_HALF_WIDTH_M;
  const atmForce_N = ATMOSPHERIC_PRESSURE_PA * aEff_m2;

  if (sG <= lo) {
    const vTot = Math.max(MIN_VOLUME_M3, vTot0_m3 - aEff_m2 * sG);
    const p = p0_Pa * Math.pow(vTot0_m3 / vTot, gamma);
    return p * aEff_m2 - atmForce_N;
  }

  if (sG >= hi) {
    const vPos = Math.max(MIN_VOLUME_M3, vPos0_m3 - aPos_m2 * sG);
    const vNeg = Math.max(MIN_VOLUME_M3, vNeg0_m3 + aNeg_m2 * sG);
    const pPos = pEq_Pa * Math.pow(vPosEq_m3 / vPos, gamma);
    const pNeg = pEq_Pa * Math.pow(vNegEq_m3 / vNeg, gamma);
    return pPos * aPos_m2 - pNeg * aNeg_m2 - atmForce_N;
  }

  // Cubic smoothstep blend over s_eq ± 0.5 mm for C^1 stiffness continuity
  const vTot = Math.max(MIN_VOLUME_M3, vTot0_m3 - aEff_m2 * sG);
  const fEq = p0_Pa * Math.pow(vTot0_m3 / vTot, gamma) * aEff_m2 - atmForce_N;

  const vPos = Math.max(MIN_VOLUME_M3, vPos0_m3 - aPos_m2 * sG);
  const vNeg = Math.max(MIN_VOLUME_M3, vNeg0_m3 + aNeg_m2 * sG);
  const pPos = pEq_Pa * Math.pow(vPosEq_m3 / vPos, gamma);
  const pNeg = pEq_Pa * Math.pow(vNegEq_m3 / vNeg, gamma);
  const fIso = pPos * aPos_m2 - pNeg * aNeg_m2 - atmForce_N;

  const w = smoothstep01((sG - lo) / (2 * DIMPLE_BLEND_HALF_WIDTH_M));
  return fEq * (1 - w) + fIso * w;
}

/**
 * Create a precomputed, zero-allocation EVOL air spring model for RK4 stepping.
 */
export function createAirSpringModel(
  spec: AirSpringSpec,
  maxStroke_m: number,
  psi: number,
  volumeTokens: number,
): AirSpringModel {
  const clampedPsi = clamp(psi, spec.minPsi, spec.maxPsi);
  const clampedTokens = clamp(volumeTokens, spec.minTokens, spec.maxTokens);

  const p0_Pa = clampedPsi * PA_PER_PSI + ATMOSPHERIC_PRESSURE_PA;
  const vPos0_m3 = Math.max(
    MIN_VOLUME_M3,
    (spec.basePosVolume_cc - clampedTokens * spec.tokenVolume_cc) * M3_PER_CC,
  );
  const vNeg0_m3 = Math.max(MIN_VOLUME_M3, spec.initNegVolume_cc * M3_PER_CC);
  const vTot0_m3 = vPos0_m3 + vNeg0_m3;
  const aPos_m2 = spec.posArea_mm2 * M2_PER_MM2;
  const aNeg_m2 = spec.negArea_mm2 * M2_PER_MM2;
  const aEff_m2 = aPos_m2 - aNeg_m2;
  const sEq_m = spec.dimpleEqStroke_mm * M_PER_MM;
  const maxGasStroke_m = AIR_STROKE_CLAMP_FRACTION * maxStroke_m;

  // Precompute dimple-crossing state for both static (isothermal) and dynamic (polytropic) exponents
  const vTotEq_m3 = Math.max(MIN_VOLUME_M3, vTot0_m3 - aEff_m2 * sEq_m);
  const vPosEq_m3 = Math.max(MIN_VOLUME_M3, vPos0_m3 - aPos_m2 * sEq_m);
  const vNegEq_m3 = Math.max(MIN_VOLUME_M3, vNeg0_m3 + aNeg_m2 * sEq_m);

  const gammaStatic = spec.gammaStatic;
  const gammaDynamic = spec.gammaDynamic;
  const pEqStatic_Pa = p0_Pa * Math.pow(vTot0_m3 / vTotEq_m3, gammaStatic);
  const pEqDynamic_Pa = p0_Pa * Math.pow(vTot0_m3 / vTotEq_m3, gammaDynamic);

  function evaluateWithGamma(stroke_m: number, gamma: number): number {
    const pEq_Pa =
      gamma === gammaStatic
        ? pEqStatic_Pa
        : gamma === gammaDynamic
          ? pEqDynamic_Pa
          : p0_Pa * Math.pow(vTot0_m3 / vTotEq_m3, gamma);
    return evalAirForceCore(
      stroke_m,
      maxGasStroke_m,
      p0_Pa,
      vPos0_m3,
      vNeg0_m3,
      vTot0_m3,
      aPos_m2,
      aNeg_m2,
      aEff_m2,
      sEq_m,
      pEq_Pa,
      vPosEq_m3,
      vNegEq_m3,
      gamma,
    );
  }

  function evaluate(stroke_m: number, gammaMode: AirGammaMode): number {
    if (gammaMode === 'static') {
      return evalAirForceCore(
        stroke_m,
        maxGasStroke_m,
        p0_Pa,
        vPos0_m3,
        vNeg0_m3,
        vTot0_m3,
        aPos_m2,
        aNeg_m2,
        aEff_m2,
        sEq_m,
        pEqStatic_Pa,
        vPosEq_m3,
        vNegEq_m3,
        gammaStatic,
      );
    }
    return evalAirForceCore(
      stroke_m,
      maxGasStroke_m,
      p0_Pa,
      vPos0_m3,
      vNeg0_m3,
      vTot0_m3,
      aPos_m2,
      aNeg_m2,
      aEff_m2,
      sEq_m,
      pEqDynamic_Pa,
      vPosEq_m3,
      vNegEq_m3,
      gammaDynamic,
    );
  }

  function evaluatePotentialEnergy(stroke_m: number, gammaMode: AirGammaMode): number {
    if (stroke_m < 0) {
      // evaluate(s) is constant F(0) for s < 0
      return evaluate(0, gammaMode) * stroke_m;
    }
    const target = clamp(stroke_m, 0, maxGasStroke_m);
    const steps = 64;
    const ds = target / steps;
    let sum = 0.5 * (evaluate(0, gammaMode) + evaluate(target, gammaMode));
    for (let i = 1; i < steps; i++) {
      sum += evaluate(i * ds, gammaMode);
    }
    let pe = sum * ds;
    if (stroke_m > maxGasStroke_m) {
      // evaluate(s) is constant F(maxGasStroke_m) past the gas clamp
      pe += evaluate(maxGasStroke_m, gammaMode) * (stroke_m - maxGasStroke_m);
    }
    return pe;
  }

  return {
    spec,
    maxStroke_m,
    maxGasStroke_m,
    p0_Pa,
    vPos0_m3,
    vNeg0_m3,
    vTot0_m3,
    aPos_m2,
    aNeg_m2,
    aEff_m2,
    sEq_m,
    evaluate,
    evaluateWithGamma,
    evaluatePotentialEnergy,
  };
}

/**
 * Pure functional EVOL dual-chamber air spring evaluation [N].
 * Use `createAirSpringModel` inside tight RK4 loops to avoid repeated precomputation.
 */
export function evaluateAirSpringForce(
  stroke_m: number,
  psi: number,
  volumeTokens: number,
  maxStroke_m: number,
  spec: AirSpringSpec,
  gamma: number = spec.gammaDynamic,
): number {
  const model = createAirSpringModel(spec, maxStroke_m, psi, volumeTokens);
  return model.evaluateWithGamma(stroke_m, gamma);
}
