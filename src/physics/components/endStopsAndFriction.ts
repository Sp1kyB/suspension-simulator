/**
 * Progressive MCU Bottom-Out / Top-Out Elastomers & Stribeck / Bushing Friction (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5C & §2.6C
 */

import type { EndStopAndFrictionSpec } from '../../types/contracts';

/** Mechanical solid-stop wall constants strictly outside [−3 mm, maxStroke_m] (normal riding unchanged). */
const HARD_BO_K_N_M2 = 6.0e11;
const HARD_BO_C_NS_M2 = 3.0e7;
const HARD_TO_THRESHOLD_M = -0.003;
const HARD_TO_K_N_M2 = 2.0e11;
const HARD_TO_C_NS_M2 = 2.0e7;

/**
 * Progressive quadratic MCU bottom-out bumper force [N] with non-adhesive hysteresis damping.
 * Includes a C^1 mechanical solid-stop wall strictly above `maxStroke_m` when provided.
 * Returns 0 for s <= bottomOutStart_m.
 */
export function evaluateBottomOutForce(
  stroke_m: number,
  shaftVel_mps: number,
  spec: EndStopAndFrictionSpec,
  maxStroke_m?: number,
): number {
  if (stroke_m <= spec.bottomOutStart_m) {
    return 0;
  }
  const d = stroke_m - spec.bottomOutStart_m;
  const vComp = shaftVel_mps > 0 ? shaftVel_mps : 0;
  let force = spec.kBo_N_m2 * d * d + spec.cBo_Ns_m2 * d * vComp;
  if (maxStroke_m !== undefined && stroke_m > maxStroke_m) {
    const dHard = stroke_m - maxStroke_m;
    force += HARD_BO_K_N_M2 * dHard * dHard + HARD_BO_C_NS_M2 * dHard * vComp;
  }
  return force > 0 ? force : 0;
}

/**
 * Progressive quadratic NBR/MCU top-out bumper force [N] with non-adhesive extension damping.
 * Includes a C^1 mechanical top-out stop strictly below -3.0 mm.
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
  let mag = spec.kTo_N_m2 * d * d + spec.cTo_Ns_m2 * d * vExt;
  if (stroke_m < HARD_TO_THRESHOLD_M) {
    const dHardTo = HARD_TO_THRESHOLD_M - stroke_m;
    mag += HARD_TO_K_N_M2 * dHardTo * dHardTo + HARD_TO_C_NS_M2 * dHardTo * vExt;
  }
  return mag > 0 ? -mag : 0;
}

/** Combined conservative + dissipative end-stop force [N]. */
export function evaluateEndStopForce(
  stroke_m: number,
  shaftVel_mps: number,
  spec: EndStopAndFrictionSpec,
  maxStroke_m?: number,
): number {
  if (stroke_m > spec.bottomOutStart_m) {
    return evaluateBottomOutForce(stroke_m, shaftVel_mps, spec, maxStroke_m);
  }
  if (stroke_m < 0) {
    return evaluateTopOutForce(stroke_m, shaftVel_mps, spec);
  }
  return 0;
}

/** Stored elastic potential energy in bottom-out and top-out MCU elastomers + solid-stop walls relative to s = 0 [J]. */
export function evaluateEndStopPotentialEnergy(
  stroke_m: number,
  spec: EndStopAndFrictionSpec,
  maxStroke_m?: number,
): number {
  if (stroke_m > spec.bottomOutStart_m) {
    const d = stroke_m - spec.bottomOutStart_m;
    let pe = (spec.kBo_N_m2 * d * d * d) / 3;
    if (maxStroke_m !== undefined && stroke_m > maxStroke_m) {
      const dHard = stroke_m - maxStroke_m;
      pe += (HARD_BO_K_N_M2 * dHard * dHard * dHard) / 3;
    }
    return pe;
  }
  if (stroke_m < 0) {
    const d = -stroke_m;
    let pe = (spec.kTo_N_m2 * d * d * d) / 3;
    if (stroke_m < HARD_TO_THRESHOLD_M) {
      const dHardTo = HARD_TO_THRESHOLD_M - stroke_m;
      pe += (HARD_TO_K_N_M2 * dHardTo * dHardTo * dHardTo) / 3;
    }
    return pe;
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
