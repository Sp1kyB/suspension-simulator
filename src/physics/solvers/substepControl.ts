/**
 * Predictive substep selection shared by the quarter-bike and full-bike RK4 solvers (§2.8, #158)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 *
 * Two rules, the finer one wins:
 *  1. Zones: bumpers, HBO, tyre contact, shaft reversal and solid backstops get a fixed refinement.
 *  2. Eigenvalue guard: whatever the zone, the step h must keep |h * lambda| within
 *     `EIGENVALUE_STEP_LIMIT` for the steepest damping or friction slope it can meet.
 */

import { type ExtendedSuspensionShaftPort, TOP_OUT_BACKSTOP_START_M } from '../components';

/** Substeps per base step near bumpers, HBO, tyre contact and shaft reversal [CALIBRATED ESTIMATE] */
export const STIFF_SUBSTEPS = 4;
/** Substeps per base step when a solid backstop is within reach [CALIBRATED ESTIMATE] */
export const WALL_SUBSTEPS = 8;
/** Finest substeps per base step the eigenvalue guard may ask for: 16 kHz (#158) [CALIBRATED ESTIMATE] */
export const MAX_SUBSTEPS = 16;
/** Largest |h * lambda| of a substep; RK4 is stable on the real axis to 2.785 (#158) [CALIBRATED ESTIMATE] */
export const EIGENVALUE_STEP_LIMIT = 1.8;
/** Tyre deflection half-band treated as contact transition [CALIBRATED ESTIMATE] */
export const STIFF_TYRE_BAND_M = 0.004;
/** Shaft speed half-band treated as friction reversal [CALIBRATED ESTIMATE] */
export const STIFF_SHAFT_VEL_BAND_MPS = 0.015;
/** Stroke fraction below which the top-out zone is substepped [CALIBRATED ESTIMATE] */
export const STIFF_STROKE_LOW_FRACTION = 0.04;
/** Stroke fraction above which the HBO and bumper zones are substepped [CALIBRATED ESTIMATE] */
export const STIFF_STROKE_HIGH_FRACTION = 0.78;

/** Motion of one suspension end at the start of a substep. */
export interface EndMotion {
  stroke_m: number;
  shaftVel_mps: number;
  shaftAcc_mps2: number;
  tyreDefl_m: number;
  tyreDeflVel_mps: number;
  tyreDeflAcc_mps2: number;
  /** Bushing normal load [N], which sets the friction slope */
  normalLoad_N: number;
  motionRatio: number;
}

export function createEndMotion(): EndMotion {
  return {
    stroke_m: 0,
    shaftVel_mps: 0,
    shaftAcc_mps2: 0,
    tyreDefl_m: 0,
    tyreDeflVel_mps: 0,
    tyreDeflAcc_mps2: 0,
    normalLoad_N: 0,
    motionRatio: 1,
  };
}

/** Position after h_s, including the 1/2 a h^2 that a hit adds within one base step (#158, N-03). */
function project(x: number, v: number, a: number, h_s: number): number {
  return x + (v + 0.5 * a * h_s) * h_s;
}

/**
 * Substep for the stiff zones one end will reach, in ticks of dt_s / MAX_SUBSTEPS. Looks ahead along
 * the current motion, so a fast stroke is refined before it reaches a stiff zone, not once inside.
 */
export function selectZoneTicks(m: EndMotion, maxStroke_m: number, dt_s: number): number {
  const s = m.stroke_m;
  const v = m.shaftVel_mps;
  const acc = m.shaftAcc_mps2;

  // Solid backstops: would the next stiff-tier substep reach one?
  const stiffEnd_m = project(s, v, acc, dt_s / STIFF_SUBSTEPS);
  if (Math.max(s, stiffEnd_m) > maxStroke_m || Math.min(s, stiffEnd_m) < TOP_OUT_BACKSTOP_START_M) {
    return MAX_SUBSTEPS / WALL_SUBSTEPS;
  }

  // Bumpers, HBO, tyre contact transition, shaft reversal: would the next base step reach one?
  const strokeEnd_m = project(s, v, acc, dt_s);
  const tyre_m = m.tyreDefl_m;
  const tyreEnd_m = project(tyre_m, m.tyreDeflVel_mps, m.tyreDeflAcc_mps2, dt_s);
  const velEnd_mps = v + acc * dt_s;
  if (
    Math.max(s, strokeEnd_m) > STIFF_STROKE_HIGH_FRACTION * maxStroke_m ||
    Math.min(s, strokeEnd_m) < STIFF_STROKE_LOW_FRACTION * maxStroke_m ||
    (Math.max(tyre_m, tyreEnd_m) > -STIFF_TYRE_BAND_M &&
      Math.min(tyre_m, tyreEnd_m) < STIFF_TYRE_BAND_M) ||
    (Math.max(v, velEnd_mps) > -STIFF_SHAFT_VEL_BAND_MPS &&
      Math.min(v, velEnd_mps) < STIFF_SHAFT_VEL_BAND_MPS)
  ) {
    return MAX_SUBSTEPS / STIFF_SUBSTEPS;
  }
  return MAX_SUBSTEPS;
}

/**
 * Upper bound of one end's damping at the wheel [N*s/m] over the next h_s: the steepest shaft slope in
 * reach, divided by MR^2 by virtual work.
 */
export function boundWheelDamping_Ns_m(
  port: ExtendedSuspensionShaftPort,
  m: EndMotion,
  h_s: number,
): number {
  const s = m.stroke_m;
  const v = m.shaftVel_mps;
  const strokeEnd_m = project(s, v, m.shaftAcc_mps2, h_s);
  const velEnd_mps = v + m.shaftAcc_mps2 * h_s;
  const slope = port.boundVelocitySlope(
    Math.min(s, strokeEnd_m),
    Math.max(s, strokeEnd_m),
    Math.min(v, velEnd_mps),
    Math.max(v, velEnd_mps),
    m.normalLoad_N,
  );
  return slope / (m.motionRatio * m.motionRatio);
}
