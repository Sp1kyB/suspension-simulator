/**
 * Linear Steel Coil Spring + Preload Collar & 5-Position Hydraulic Bottom Out (HBO) (M2-03)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5B & §2.6B
 */

import type { CoilSpringSpec, HboPosition, HboSpec } from '../../types/contracts';
import { M_PER_MM, N_PER_M_PER_LB_IN, PA_PER_PSI } from '../constants/oemSpecs';

export interface CoilSpringModel {
  readonly spec: CoilSpringSpec;
  readonly springRate_N_m: number;
  readonly preload_m: number;
  /** Constant outward push of the reservoir gas on the damper shaft [N]. */
  readonly gasForce_N: number;
  /** Zero-allocation axial coil spring + reservoir gas force [N] (+F resists compression). */
  evaluate(stroke_m: number): number;
  /** Stored potential energy of the coil and reservoir gas relative to s = 0 [J]. */
  evaluatePotentialEnergy(stroke_m: number): number;
}

export interface HboModel {
  readonly spec: HboSpec;
  readonly position: HboPosition;
  readonly onsetStroke_m: number;
  readonly activeLength_m: number;
  readonly coeff_Ns_m: number;
  /** Turbulent orifice coefficient [N*s^2/m^2], or null for a spec that only has the linear law. */
  readonly turbulentCoeff_Ns2_m2: number | null;
  /** Zero-allocation hydraulic bottom-out force [N] (active only when s > S_HBO and v_s > 0). */
  evaluate(stroke_m: number, shaftVel_mps: number): number;
  /** dF/dv [N*s/m], which rises with both stroke and speed. */
  evaluateVelocitySlope(stroke_m: number, shaftVel_mps: number): number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Reservoir gas force on the damper shaft [N]: F_gas = P_gauge * pi/4 * d_shaft^2.
 * Held constant: the reservoir volume is not published, so the small rise as the shaft enters is left out.
 */
export function computeReservoirGasForce_N(spec: CoilSpringSpec): number {
  const d_m = spec.damperShaftDiameter_mm * M_PER_MM;
  return spec.reservoirGasPressure_psi * PA_PER_PSI * (Math.PI / 4) * d_m * d_m;
}

/**
 * Create a precomputed, zero-allocation linear steel coil spring model.
 * F_coil(s) = k_coil * max(0, s + x_pre) + F_gas
 * The gas acts on the shaft, not the coil, so it still pushes when the coil is loose.
 */
export function createCoilSpringModel(
  spec: CoilSpringSpec,
  coilRate_lbIn: number,
  preloadTurns: number,
): CoilSpringModel {
  const springRate_N_m = coilRate_lbIn * N_PER_M_PER_LB_IN;
  const clampedTurns = clamp(preloadTurns, spec.minPreloadTurns, spec.maxPreloadTurns);
  const preload_m = clampedTurns * spec.pitch_mmPerTurn * M_PER_MM;
  const gasForce_N = computeReservoirGasForce_N(spec);

  function evaluate(stroke_m: number): number {
    const compression = stroke_m + preload_m;
    return (compression > 0 ? springRate_N_m * compression : 0) + gasForce_N;
  }

  function evaluatePotentialEnergy(stroke_m: number): number {
    const u0 = preload_m;
    const u = Math.max(0, stroke_m + preload_m);
    return 0.5 * springRate_N_m * (u * u - u0 * u0) + gasForce_N * stroke_m;
  }

  return {
    spec,
    springRate_N_m,
    preload_m,
    gasForce_N,
    evaluate,
    evaluatePotentialEnergy,
  };
}

/**
 * Pure functional linear coil spring + reservoir gas evaluation [N].
 */
export function evaluateCoilSpringForce(
  stroke_m: number,
  coilRate_lbIn: number,
  preloadTurns: number,
  spec: CoilSpringSpec,
): number {
  const springRate_N_m = coilRate_lbIn * N_PER_M_PER_LB_IN;
  const clampedTurns = clamp(preloadTurns, spec.minPreloadTurns, spec.maxPreloadTurns);
  const preload_m = clampedTurns * spec.pitch_mmPerTurn * M_PER_MM;
  const compression = stroke_m + preload_m;
  return (compression > 0 ? springRate_N_m * compression : 0) + computeReservoirGasForce_N(spec);
}

/**
 * Create a precomputed, zero-allocation 5-position Hydraulic Bottom Out (HBO) model.
 * Active exclusively during compression (v_s > 0) in the final 20% of stroke (s > S_HBO).
 * The needle throttles oil through a small orifice, so the force follows u^2 * v * |v| (#159, DEC-15);
 * a spec without turbulent coefficients keeps the linear law u^2 * v.
 */
export function createHboModel(
  hboSpec: HboSpec,
  maxStroke_m: number,
  hboPosition: HboPosition,
): HboModel {
  const onsetStroke_m = hboSpec.onsetFraction * maxStroke_m;
  const activeLength_m = hboSpec.activeLength_m;
  const invActiveLength = 1 / activeLength_m;
  const posIdx = clamp(Math.round(hboPosition) - 1, 0, hboSpec.positions - 1) as 0 | 1 | 2 | 3 | 4;
  const resolvedPos = (posIdx + 1) as HboPosition;
  const coeff_Ns_m = hboSpec.coeffsByPosition_Ns_m[posIdx];
  const turbulentCoeff_Ns2_m2 = hboSpec.turbulentCoeffsByPosition_Ns2_m2?.[posIdx] ?? null;

  function evaluate(stroke_m: number, shaftVel_mps: number): number {
    if (stroke_m <= onsetStroke_m || shaftVel_mps <= 0) {
      return 0;
    }
    const u = (stroke_m - onsetStroke_m) * invActiveLength;
    return turbulentCoeff_Ns2_m2 === null
      ? coeff_Ns_m * u * u * shaftVel_mps
      : turbulentCoeff_Ns2_m2 * u * u * shaftVel_mps * shaftVel_mps;
  }

  function evaluateVelocitySlope(stroke_m: number, shaftVel_mps: number): number {
    if (stroke_m <= onsetStroke_m || shaftVel_mps <= 0) {
      return 0;
    }
    const u = (stroke_m - onsetStroke_m) * invActiveLength;
    return turbulentCoeff_Ns2_m2 === null
      ? coeff_Ns_m * u * u
      : 2 * turbulentCoeff_Ns2_m2 * u * u * shaftVel_mps;
  }

  return {
    spec: hboSpec,
    position: resolvedPos,
    onsetStroke_m,
    activeLength_m,
    coeff_Ns_m,
    turbulentCoeff_Ns2_m2,
    evaluate,
    evaluateVelocitySlope,
  };
}

/**
 * Pure functional 5-position HBO force evaluation [N].
 * Returns 0 if hboSpec is null, stroke_m <= S_HBO, or shaftVel_mps <= 0.
 */
export function evaluateHboForce(
  stroke_m: number,
  shaftVel_mps: number,
  maxStroke_m: number,
  hboPosition: HboPosition,
  hboSpec: HboSpec | null,
): number {
  if (!hboSpec || shaftVel_mps <= 0) {
    return 0;
  }
  const onsetStroke_m = hboSpec.onsetFraction * maxStroke_m;
  if (stroke_m <= onsetStroke_m) {
    return 0;
  }
  const posIdx = clamp(Math.round(hboPosition) - 1, 0, hboSpec.positions - 1) as 0 | 1 | 2 | 3 | 4;
  const turbulentCoeff_Ns2_m2 = hboSpec.turbulentCoeffsByPosition_Ns2_m2?.[posIdx];
  const u = (stroke_m - onsetStroke_m) / hboSpec.activeLength_m;
  return turbulentCoeff_Ns2_m2 === undefined
    ? hboSpec.coeffsByPosition_Ns_m[posIdx] * u * u * shaftVel_mps
    : turbulentCoeff_Ns2_m2 * u * u * shaftVel_mps * shaftVel_mps;
}
