/**
 * Unilateral Non-Adhesive Softplus Kelvin-Voigt Tyre Contact Mechanics (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.4
 */

import { TYRE_CONTACT_EPS_M } from '../constants/oemSpecs';

/** Contact force is exactly zero at and below this deflection, in units of eps [CALIBRATED ESTIMATE] */
const TYRE_CUTOFF_EPS = -4.0;
/** Deflection from which the softplus law is unmodified, in units of eps [CALIBRATED ESTIMATE] */
const TYRE_FADE_END_EPS = -2.0;

/** Above this, log(1 + e^x) = x + e^-x to double rounding (the next term is e^-2x / 2 < 1.2e-16) */
const SOFTPLUS_LINEAR_EPS = 18.0;

/**
 * Evaluate unilateral non-adhesive tyre vertical contact force [N].
 *  - Airborne zero-force flight for delta_t <= -4 * eps
 *  - C^1 smoothstep fade from that cutoff to -2 * eps, so the force has no step there (ISS-061)
 *  - Softplus C^1 contact onset around delta_t = 0
 *  - Strictly non-adhesive: max(0, k_t * delta_eff + c_t * sigma(delta_t/eps) * deltaDot_t)
 */
export function evaluateTyreForce(
  deltaT_m: number,
  deltaTDot_mps: number,
  kTyre_N_m: number,
  cTyre_Ns_m: number,
  eps_m: number = TYRE_CONTACT_EPS_M,
): number {
  const x = deltaT_m / eps_m;
  if (x <= TYRE_CUTOFF_EPS) {
    return 0;
  }
  let deltaEff: number;
  let sigma: number;
  if (x > 30.0) {
    deltaEff = deltaT_m;
    sigma = 1.0;
  } else if (x > SOFTPLUS_LINEAR_EPS) {
    const decay = Math.exp(-x);
    deltaEff = deltaT_m + eps_m * decay;
    sigma = 1.0 / (1.0 + decay);
  } else {
    const expX = Math.exp(x);
    deltaEff = eps_m * Math.log1p(expX);
    sigma = expX / (1.0 + expX);
  }
  let f = kTyre_N_m * deltaEff + cTyre_Ns_m * sigma * deltaTDot_mps;
  if (x < TYRE_FADE_END_EPS) {
    const t = (x - TYRE_CUTOFF_EPS) / (TYRE_FADE_END_EPS - TYRE_CUTOFF_EPS);
    f *= t * t * (3 - 2 * t);
  }
  return f > 0 ? f : 0;
}

/**
 * Invert the softplus elastic branch so static equilibrium satisfies F_tyre(delta_t, 0) === staticLoad_N.
 */
export function solveStaticTyreDeflection(
  staticLoad_N: number,
  kTyre_N_m: number,
  eps_m: number = TYRE_CONTACT_EPS_M,
): number {
  if (staticLoad_N <= 0 || kTyre_N_m <= 0) {
    return 0;
  }
  const y = staticLoad_N / (kTyre_N_m * eps_m);
  if (y > 30.0) {
    return staticLoad_N / kTyre_N_m;
  }
  const delta_m = eps_m * Math.log(Math.expm1(y));
  if (delta_m >= TYRE_FADE_END_EPS * eps_m) {
    return delta_m;
  }
  // Featherweight loads inside the fade have no closed-form inverse
  let lo = TYRE_CUTOFF_EPS * eps_m;
  let hi = TYRE_FADE_END_EPS * eps_m;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (evaluateTyreForce(mid, 0, kTyre_N_m, 0, eps_m) < staticLoad_N) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Stored elastic potential energy in the softplus tyre spring [J] relative to delta_t <= -4 * eps.
 * Computed analytically when well in contact, otherwise via compact trapezoidal quadrature.
 */
export function evaluateTyrePotentialEnergy(
  deltaT_m: number,
  kTyre_N_m: number,
  eps_m: number = TYRE_CONTACT_EPS_M,
): number {
  const x = deltaT_m / eps_m;
  if (x <= -4.0) {
    return 0;
  }
  const start = -4.0 * eps_m;
  const steps = 32;
  const dx = (deltaT_m - start) / steps;
  let sum = 0.5 * (evaluateTyreForce(start, 0, kTyre_N_m, 0, eps_m) + evaluateTyreForce(deltaT_m, 0, kTyre_N_m, 0, eps_m));
  for (let i = 1; i < steps; i++) {
    sum += evaluateTyreForce(start + i * dx, 0, kTyre_N_m, 0, eps_m);
  }
  return sum * dx;
}
