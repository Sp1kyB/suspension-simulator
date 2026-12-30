/**
 * Progressive MCU Bottom-Out / Top-Out Elastomers & Stribeck / Bushing Friction (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5C & §2.6C
 */

import type { EndStopAndFrictionSpec } from '../../types/contracts';

/**
 * Progressive quadratic MCU bottom-out bumper force [N] with non-adhesive hysteresis damping.
 * Returns 0 for s <= bottomOutStart_m.
 */
export function evaluateBottomOutForce(
  stroke_m: number,
  shaftVel_mps: number,
  spec: EndStopAndFrictionSpec,
): number {
  if (stroke_m <= spec.bottomOutStart_m) {
    return 0;
  }
  const d = stroke_m - spec.bottomOutStart_m;
  const vComp = shaftVel_mps > 0 ? shaftVel_mps : 0;
  const force = spec.kBo_N_m2 * d * d + spec.cBo_Ns_m2 * d * vComp;
  return force > 0 ? force : 0;
}

/**
 * Progressive quadratic NBR/MCU top-out bumper force [N] with non-adhesive extension damping.
 * Negative sign opposes further extension below s = 0. Returns 0 for s >= 0.
 */
export function evaluateTopOutForce(
  stroke_m: number,
  shaftVel_mps: number,
  spec: EndStopAndFrictionSpec,
): number {
  if (stroke_m >= 0) {
    return 0;
  }
  const d = -stroke_m;
  const vExt = shaftVel_mps < 0 ? -shaftVel_mps : 0;
  const mag = spec.kTo_N_m2 * d * d + spec.cTo_Ns_m2 * d * vExt;
  return mag > 0 ? -mag : 0;
}

/** Combined conservative + dissipative end-stop force [N]. */
export function evaluateEndStopForce(
  stroke_m: number,
  shaftVel_mps: number,
  spec: EndStopAndFrictionSpec,
): number {
  if (stroke_m > spec.bottomOutStart_m) {
    return evaluateBottomOutForce(stroke_m, shaftVel_mps, spec);
  }
  if (stroke_m < 0) {
    return evaluateTopOutForce(stroke_m, shaftVel_mps, spec);
  }
  return 0;
}

/** Stored elastic potential energy in bottom-out and top-out MCU elastomers relative to s = 0 [J]. */
export function evaluateEndStopPotentialEnergy(
  stroke_m: number,
  spec: EndStopAndFrictionSpec,
): number {
  if (stroke_m > spec.bottomOutStart_m) {
    const d = stroke_m - spec.bottomOutStart_m;
    return (spec.kBo_N_m2 * d * d * d) / 3;
  }
  if (stroke_m < 0) {
    const d = -stroke_m;
    return (spec.kTo_N_m2 * d * d * d) / 3;
  }
  return 0;
}

/**
 * Regularised Stribeck seal stiction + PTFE stanchion bushing normal-force friction [N] (§2.6C).
 * Zero jump at v_s = 0 via tanh(v_s / v_fric).
 */
export function evaluateFrictionForce(
  shaftVel_mps: number,
  normalLoad_N: number,
  spec: EndStopAndFrictionSpec,
): number {
  if (shaftVel_mps === 0) {
    return 0;
  }
  const ratio = shaftVel_mps / spec.vBreakaway_mps;
  const mag =
    spec.sealDynamic_N +
    (spec.sealBreakaway_N - spec.sealDynamic_N) * Math.exp(-(ratio * ratio)) +
    spec.bushingMu * Math.abs(normalLoad_N);
  return mag * Math.tanh(shaftVel_mps / spec.vFric_mps);
}
