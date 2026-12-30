/**
 * Unilateral Non-Adhesive Softplus Kelvin-Voigt Tyre Contact Mechanics (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.4
 */

import { TYRE_CONTACT_EPS_M } from '../constants/oemSpecs';

/**
 * Evaluate unilateral non-adhesive tyre vertical contact force [N].
 *  - Airborne zero-force flight for delta_t <= -4 * eps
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
  if (x <= -4.0) {
    return 0;
  }
  let deltaEff: number;
  let sigma: number;
  if (x > 30.0) {
    deltaEff = deltaT_m;
    sigma = 1.0;
  } else {
    const expX = Math.exp(x);
    deltaEff = eps_m * Math.log1p(expX);
    sigma = expX / (1.0 + expX);
  }
  const f = kTyre_N_m * deltaEff + cTyre_Ns_m * sigma * deltaTDot_mps;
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
  return eps_m * Math.log(Math.expm1(y));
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
