/**
 * Progressive MCU Bottom-Out / Top-Out Elastomers & Stribeck / Bushing Friction (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5C & §2.6C
 */

import type { EndStopAndFrictionSpec } from '../../types/contracts';

/**
 * Solid backstop for extreme overloads only: a C^1 quadratic contact beyond the bumper's full
 * compression (s > S_max) and beyond the top-out pad (s < -3 mm). Sized so the 2.0 m / 115 kg corner
 * stays inside [-5 mm, S_max + 2 mm] (elastic force <= 40 kN at 2 mm) while remaining resolvable at
 * 8 kHz on the unsprung mass. Stock 75 kg hits at 7.5 m/s must be arrested by the MCU bumper alone.
 */
/** Backstop quadratic stiffness [N/m^2] [CALIBRATED ESTIMATE] */
export const BACKSTOP_K_N_M2 = 1.0e10;
/** Backstop compression-only damping [N*s/m^2] [CALIBRATED ESTIMATE] */
export const BACKSTOP_C_NS_M2 = 1.2e7;
/** Stroke at which the top-out backstop engages [m] [CALIBRATED ESTIMATE] */
export const TOP_OUT_BACKSTOP_START_M = -0.003;

/**
 * Progressive quadratic MCU bottom-out bumper force [N] with non-adhesive hysteresis damping.
 * Includes the C^1 solid backstop strictly above `maxStroke_m` when provided.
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
    force += BACKSTOP_K_N_M2 * dHard * dHard + BACKSTOP_C_NS_M2 * dHard * vComp;
  }
  return force > 0 ? force : 0;
}

/**
 * Progressive quadratic NBR/MCU top-out bumper force [N] with non-adhesive extension damping.
 * Includes the C^1 solid backstop strictly below TOP_OUT_BACKSTOP_START_M.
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
  if (stroke_m < TOP_OUT_BACKSTOP_START_M) {
    const dHardTo = TOP_OUT_BACKSTOP_START_M - stroke_m;
    mag += BACKSTOP_K_N_M2 * dHardTo * dHardTo + BACKSTOP_C_NS_M2 * dHardTo * vExt;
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

/** Stored elastic potential energy in bottom-out and top-out MCU elastomers + solid backstops relative to s = 0 [J]. */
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
      pe += (BACKSTOP_K_N_M2 * dHard * dHard * dHard) / 3;
    }
    return pe;
  }
  if (stroke_m < 0) {
    const d = -stroke_m;
    let pe = (spec.kTo_N_m2 * d * d * d) / 3;
    if (stroke_m < TOP_OUT_BACKSTOP_START_M) {
      const dHardTo = TOP_OUT_BACKSTOP_START_M - stroke_m;
      pe += (BACKSTOP_K_N_M2 * dHardTo * dHardTo * dHardTo) / 3;
    }
    return pe;
  }
  return 0;
}

/**
 * Regularised Stribeck seal stiction + PTFE stanchion bushing normal-force friction [N] (§2.6C).
 * Zero jump at v_s = 0 via tanh(v_s / v_fric). The width stays at v_fric whatever the bushing load
 * (#158): a loaded fork holds as firmly as Coulomb friction should, and the solvers meet the steep
 * slope at rest with shorter substeps (`boundFrictionSlope`).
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
  const ratioSq = ratio * ratio;
  // Both cut-offs are below double rounding: exp(-50) ~ 2e-22, and tanh(x) === 1 for x > 20
  const stribeck = ratioSq > 50 ? 0 : Math.exp(-ratioSq);
  const bushing_N = spec.bushingMu * Math.abs(normalLoad_N);
  const mag =
    spec.sealDynamic_N + (spec.sealBreakaway_N - spec.sealDynamic_N) * stribeck + bushing_N;
  const x = shaftVel_mps / spec.vFric_mps;
  return mag * (x > 20 ? 1 : x < -20 ? -1 : Math.tanh(x));
}

/**
 * Upper bound of dF_friction/dv [N*s/m] at every shaft speed of at least `minSpeed_mps` in magnitude.
 * Both factors of mag(v) * sech^2(v / v_fric) / v_fric fall with speed, so the slowest speed is worst.
 */
export function boundFrictionSlope(
  minSpeed_mps: number,
  normalLoad_N: number,
  spec: EndStopAndFrictionSpec,
): number {
  const x = minSpeed_mps / spec.vFric_mps;
  if (x > 20) {
    return 0;
  }
  const ratio = minSpeed_mps / spec.vBreakaway_mps;
  const mag =
    spec.sealDynamic_N +
    (spec.sealBreakaway_N - spec.sealDynamic_N) * Math.exp(-ratio * ratio) +
    spec.bushingMu * Math.abs(normalLoad_N);
  const sech = 1 / Math.cosh(x);
  return (mag * sech * sech) / spec.vFric_mps;
}

/** Upper bound of the end stops' damping slope dF/dv [N*s/m] for strokes in [lo_m, hi_m]. */
export function boundEndStopVelocitySlope(
  lo_m: number,
  hi_m: number,
  spec: EndStopAndFrictionSpec,
  maxStroke_m: number,
): number {
  const bottom = spec.cBo_Ns_m2 * Math.max(0, hi_m - spec.bottomOutStart_m);
  const bottomHard = BACKSTOP_C_NS_M2 * Math.max(0, hi_m - maxStroke_m);
  const top = spec.cTo_Ns_m2 * Math.max(0, -lo_m);
  const topHard = BACKSTOP_C_NS_M2 * Math.max(0, TOP_OUT_BACKSTOP_START_M - lo_m);
  return Math.max(bottom + bottomHard, top + topHard);
}
