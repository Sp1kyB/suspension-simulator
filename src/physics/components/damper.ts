/**
 * Zero-Anchored Dual-Slope Hydraulic Damper with Cross-Talk & Fixed RC2T HSR (M2-04)
 * F(v) is C^0 at v = 0 (compression and rebound slopes differ there) and C^∞ on each side.
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.6A
 */

import type {
  ClickDialSpec,
  DamperChannelEnvelope,
  DamperSpec,
  SuspensionTuningParams,
} from '../../types/contracts';
import { clicksOutToFirmness, interpolateDamperChannel } from '../constants/oemSpecs';

export interface DamperCoefficients {
  readonly cLsc_Ns_m: number;
  readonly cHsc_Ns_m: number;
  readonly cHscEff_Ns_m: number;
  readonly vKneeC_mps: number;
  readonly cLsr_Ns_m: number;
  readonly cHsr_Ns_m: number;
  readonly vKneeR_mps: number;
  readonly kneeBlend_mps: number;
  readonly alphaLsc: number;
  readonly alphaHsc: number;
  readonly alphaLsr: number;
  readonly alphaHsr: number;
  readonly crossTalkKappa: number;
}

export interface DamperModel {
  readonly spec: DamperSpec;
  readonly coeffs: DamperCoefficients;
  /** Zero-allocation dual-slope damping force [N] (+F resists compression, F(0) === 0). */
  evaluate(shaftVel_mps: number): number;
}

/** Smooth C^∞ ramp r_delta(x) = 0.5 * (x + sqrt(x^2 + delta^2)). */
export function smoothRamp(x: number, delta: number): number {
  // Math.sqrt, not Math.hypot: hypot is several times slower and x is far from overflow
  return 0.5 * (x + Math.sqrt(x * x + delta * delta));
}

/**
 * Zero-anchored smooth knee h_tilde(v, v_k, delta) = r_delta(v - v_k) - r_delta(-v_k).
 * Satisfies h_tilde(0, v_k, delta) === 0 identically with smooth slope transition across v_k.
 */
export function zeroAnchoredKnee(v: number, vKnee: number, delta: number): number {
  return smoothRamp(v - vKnee, delta) - smoothRamp(-vKnee, delta);
}

/** Coefficient, knee speed and firmness of one adjuster at `clicksOut` from closed. */
function resolveChannel(envelope: DamperChannelEnvelope, dial: ClickDialSpec, clicksOut: number) {
  const alpha = clicksOutToFirmness(clicksOut, dial.maxClicksOut);
  const baseAlpha = clicksOutToFirmness(dial.defaultClicksOut, dial.maxClicksOut);
  return { alpha, ...interpolateDamperChannel(envelope, alpha, baseAlpha) };
}

/**
 * Resolve click positions to continuous dual-slope coefficients including bleed-vs-shim cross-talk.
 */
export function resolveDamperCoefficients(
  spec: DamperSpec,
  tuning: Pick<
    SuspensionTuningParams,
    'lscClicksOut' | 'hscClicksOut' | 'lsrClicksOut' | 'hsrClicksOut'
  >,
): DamperCoefficients {
  const lsc = resolveChannel(spec.lscEnvelope, spec.lsc, tuning.lscClicksOut);
  const hsc = resolveChannel(spec.hscEnvelope, spec.hsc, tuning.hscClicksOut);
  const lsr = resolveChannel(spec.lsrEnvelope, spec.lsr, tuning.lsrClicksOut);

  let alphaHsr = 0;
  let cHsr_Ns_m: number;
  let vKneeR_mps: number;

  if ('fixed_Ns_m' in spec.hsrEnvelope || spec.hsr === null) {
    // Non-adjustable factory shim stack (RockShox Super Deluxe Coil RC2T)
    if ('fixed_Ns_m' in spec.hsrEnvelope) {
      cHsr_Ns_m = spec.hsrEnvelope.fixed_Ns_m;
      vKneeR_mps = spec.hsrEnvelope.knee_mps;
    } else {
      cHsr_Ns_m = spec.hsrEnvelope.base_Ns_m;
      vKneeR_mps = 0.5 * (spec.hsrEnvelope.kneeOpen_mps + spec.hsrEnvelope.kneeClosed_mps);
    }
  } else {
    const hsr = resolveChannel(spec.hsrEnvelope, spec.hsr, tuning.hsrClicksOut);
    alphaHsr = hsr.alpha;
    cHsr_Ns_m = hsr.coeff_Ns_m;
    vKneeR_mps = hsr.knee_mps;
  }

  // LSC-to-HSC bleed-vs-shim cross-talk (§2.6A)
  const cHscEff_Ns_m = hsc.coeff_Ns_m * (1 + spec.crossTalkKappa * lsc.alpha);

  return {
    cLsc_Ns_m: lsc.coeff_Ns_m,
    cHsc_Ns_m: hsc.coeff_Ns_m,
    cHscEff_Ns_m,
    vKneeC_mps: hsc.knee_mps,
    cLsr_Ns_m: lsr.coeff_Ns_m,
    cHsr_Ns_m,
    vKneeR_mps,
    kneeBlend_mps: spec.kneeBlend_mps,
    alphaLsc: lsc.alpha,
    alphaHsc: hsc.alpha,
    alphaLsr: lsr.alpha,
    alphaHsr,
    crossTalkKappa: spec.crossTalkKappa,
  };
}

/**
 * Evaluate zero-anchored dual-slope damping force from pre-resolved coefficients [N].
 */
export function evaluateDamperForceFromCoeffs(
  shaftVel_mps: number,
  coeffs: DamperCoefficients,
): number {
  if (shaftVel_mps === 0) {
    return 0;
  }
  const delta = coeffs.kneeBlend_mps;
  if (shaftVel_mps > 0) {
    const h = zeroAnchoredKnee(shaftVel_mps, coeffs.vKneeC_mps, delta);
    return coeffs.cLsc_Ns_m * shaftVel_mps + (coeffs.cHscEff_Ns_m - coeffs.cLsc_Ns_m) * h;
  }
  const u = -shaftVel_mps;
  const h = zeroAnchoredKnee(u, coeffs.vKneeR_mps, delta);
  return -(coeffs.cLsr_Ns_m * u + (coeffs.cHsr_Ns_m - coeffs.cLsr_Ns_m) * h);
}

/** Create a precomputed, zero-allocation dual-slope damper model for RK4 stepping. */
export function createDamperModel(
  spec: DamperSpec,
  tuning: Pick<
    SuspensionTuningParams,
    'lscClicksOut' | 'hscClicksOut' | 'lsrClicksOut' | 'hsrClicksOut'
  >,
): DamperModel {
  const coeffs = resolveDamperCoefficients(spec, tuning);
  const {
    cLsc_Ns_m,
    cHscEff_Ns_m,
    vKneeC_mps,
    cLsr_Ns_m,
    cHsr_Ns_m,
    vKneeR_mps,
    kneeBlend_mps,
  } = coeffs;
  const compDeltaSlope = cHscEff_Ns_m - cLsc_Ns_m;
  const rebDeltaSlope = cHsr_Ns_m - cLsr_Ns_m;
  const rNegCompKnee = smoothRamp(-vKneeC_mps, kneeBlend_mps);
  const rNegRebKnee = smoothRamp(-vKneeR_mps, kneeBlend_mps);

  function evaluate(shaftVel_mps: number): number {
    if (shaftVel_mps === 0) {
      return 0;
    }
    if (shaftVel_mps > 0) {
      const h = smoothRamp(shaftVel_mps - vKneeC_mps, kneeBlend_mps) - rNegCompKnee;
      return cLsc_Ns_m * shaftVel_mps + compDeltaSlope * h;
    }
    const u = -shaftVel_mps;
    const h = smoothRamp(u - vKneeR_mps, kneeBlend_mps) - rNegRebKnee;
    return -(cLsr_Ns_m * u + rebDeltaSlope * h);
  }

  return {
    spec,
    coeffs,
    evaluate,
  };
}
