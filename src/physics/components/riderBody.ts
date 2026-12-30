/**
 * Sprung Rider Body Model on Unilateral Legs & Bilateral Arms (M6-03)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: docs/plan/full-bike-rider-terrain.md §3, §4; half.mjs
 */

import {
  FRAME_CG_X_M,
  M_PER_MM,
  FRAME_PITCH_INERTIA_KGM2,
  GLOBAL_CHASSIS_SPEC,
  GRAVITY_MPS2,
  RIDER_ARM_SHARE,
  RIDER_BAR_X_M,
  RIDER_DAMPING_RATIO,
  RIDER_LEG_SHARE,
  RIDER_NATURAL_FREQ_HZ,
  RIDER_PEDAL_X_M,
  RIDER_REF_INERTIA_KGM2,
  RIDER_REF_MASS_KG,
  RIDER_SPRUNG_MASS_FRACTION,
  computeSprungMass_kg,
} from '../constants/oemSpecs';
import type { WheelSetupId } from '../../types/contracts';
import { getFrameGeometry } from '../constants/frameGeometry';

export interface RiderBodyParams {
  /** Combined sprung mass M = m_{s,f} + m_{s,r} = m_b + m_d [kg] */
  readonly totalSprungMass_kg: number;
  /** Combined sprung CG longitudinal offset x_c from BB [m] */
  readonly sprungCgX_m: number;
  /** Sprung rider mass m_d supported on legs and arms [kg] */
  readonly mD_kg: number;
  /** Frame + feet mass m_b = M - m_d moving rigidly with the frame [kg] */
  readonly mB_kg: number;
  /** Rider fraction of total sprung mass m_d / M [-] */
  readonly riderShare: number;
  /** Frame + feet CG longitudinal offset x_b from BB [m] */
  readonly xB_m: number;
  /** Rider CG longitudinal offset x_d from BB [m], preserving M * x_c = m_b * x_b + m_d * x_d */
  readonly xD_m: number;
  /** Frame + feet pitch inertia I_b about x_b [kg*m^2] */
  readonly iB_kgm2: number;
  /** Rider pitch inertia I_d about x_d [kg*m^2] */
  readonly iD_kgm2: number;
  /** Total rider vertical stiffness k = k_leg + k_arm [N/m] */
  readonly kTotal_N_m: number;
  /** Total rider vertical damping c = c_leg + c_arm [N*s/m] */
  readonly cTotal_Ns_m: number;
  /** Leg vertical stiffness k_leg [N/m] */
  readonly kLeg_N_m: number;
  /** Leg vertical damping c_leg [N*s/m] */
  readonly cLeg_Ns_m: number;
  /** Arm vertical stiffness k_arm [N/m] */
  readonly kArm_N_m: number;
  /** Arm vertical damping c_arm [N*s/m] */
  readonly cArm_Ns_m: number;
  /** Static vertical leg force F_{leg,0} holding the rider in static equilibrium [N] */
  readonly fLeg0_N: number;
  /** Static vertical arm force F_{arm,0} holding the rider in static equilibrium [N] */
  readonly fArm0_N: number;
  /** Pedal lever arm from frame CG: a_leg = x_pedal - x_b [m] */
  readonly aLeg_m: number;
  /** Handlebar lever arm from frame CG: a_arm = x_bar - x_b [m] */
  readonly aArm_m: number;
  /** Pedal lever arm from rider CG: b_leg = x_pedal - x_d [m] */
  readonly bLeg_m: number;
  /** Handlebar lever arm from rider CG: b_arm = x_bar - x_d [m] */
  readonly bArm_m: number;
  /** Unloaded (zero-force) leg stretch F_{leg,0} / k_leg relative to static sag [m] */
  readonly unloadedLegStretch_m: number;
  /** Unloaded (zero-force) arm stretch F_{arm,0} / k_arm relative to static sag [m] */
  readonly unloadedArmStretch_m: number;
}

export interface MutableRiderForces {
  /** Unilateral vertical leg force [N] (>= 0; feet push on pedals only) */
  fLeg_N: number;
  /** Bilateral vertical arm force [N] (hands push or pull on bars) */
  fArm_N: number;
  /** Leg stretch relative to static equilibrium length [m] (+ extension) */
  deltaLeg_m: number;
  /** Leg stretch rate [m/s] (+ extension) */
  deltaDotLeg_mps: number;
  /** Arm stretch relative to static equilibrium length [m] (+ extension) */
  deltaArm_m: number;
  /** Arm stretch rate [m/s] (+ extension) */
  deltaDotArm_mps: number;
}

export function createMutableRiderForces(): MutableRiderForces {
  return {
    fLeg_N: 0,
    fArm_N: 0,
    deltaLeg_m: 0,
    deltaDotLeg_mps: 0,
    deltaArm_m: 0,
    deltaDotArm_mps: 0,
  };
}

/**
 * Derive coupled frame + sprung-rider mass, CG, inertia, stiffness, damping, static forces,
 * and lever arms while preserving exact combined sprung mass M and CG x_c (static sag invariant).
 */
export function computeRiderBodyParams(
  totalSprungMass_kg: number,
  sprungCgX_m: number,
  riderMass_kg: number,
  gearMass_kg: number = GLOBAL_CHASSIS_SPEC.gearMass_kg,
): RiderBodyParams {
  const mD_kg = RIDER_SPRUNG_MASS_FRACTION * (riderMass_kg + gearMass_kg);
  if (!(mD_kg > 0 && Number.isFinite(mD_kg))) {
    throw new RangeError(`Invalid sprung rider mass m_d=${String(mD_kg)} kg`);
  }
  if (!(mD_kg < totalSprungMass_kg - 1.0 && Number.isFinite(totalSprungMass_kg))) {
    throw new RangeError(
      `Sprung rider mass m_d (${mD_kg.toFixed(3)} kg) must be < totalSprungMass_kg - 1.0 (${(totalSprungMass_kg - 1.0).toFixed(3)} kg)`,
    );
  }

  const mB_kg = totalSprungMass_kg - mD_kg;
  const riderShare = mD_kg / totalSprungMass_kg;
  const xB_m = FRAME_CG_X_M;
  const xD_m = (totalSprungMass_kg * sprungCgX_m - mB_kg * xB_m) / mD_kg;

  const iB_kgm2 = FRAME_PITCH_INERTIA_KGM2;
  const iD_kgm2 = RIDER_REF_INERTIA_KGM2 * (mD_kg / RIDER_REF_MASS_KG);

  const omegaN_radps = 2 * Math.PI * RIDER_NATURAL_FREQ_HZ;
  const kTotal_N_m = mD_kg * omegaN_radps * omegaN_radps;
  const cTotal_Ns_m = 2 * RIDER_DAMPING_RATIO * Math.sqrt(kTotal_N_m * mD_kg);

  const kLeg_N_m = kTotal_N_m * RIDER_LEG_SHARE;
  const cLeg_Ns_m = cTotal_Ns_m * RIDER_LEG_SHARE;
  const kArm_N_m = kTotal_N_m * RIDER_ARM_SHARE;
  const cArm_Ns_m = cTotal_Ns_m * RIDER_ARM_SHARE;

  const contactSpanX_m = RIDER_BAR_X_M - RIDER_PEDAL_X_M;
  const fArm0_N = (mD_kg * GRAVITY_MPS2 * (xD_m - RIDER_PEDAL_X_M)) / contactSpanX_m;
  const fLeg0_N = mD_kg * GRAVITY_MPS2 - fArm0_N;

  const aLeg_m = RIDER_PEDAL_X_M - xB_m;
  const aArm_m = RIDER_BAR_X_M - xB_m;
  const bLeg_m = RIDER_PEDAL_X_M - xD_m;
  const bArm_m = RIDER_BAR_X_M - xD_m;

  const unloadedLegStretch_m = fLeg0_N / kLeg_N_m;
  const unloadedArmStretch_m = fArm0_N / kArm_N_m;

  return {
    totalSprungMass_kg,
    sprungCgX_m,
    mD_kg,
    mB_kg,
    riderShare,
    xB_m,
    xD_m,
    iB_kgm2,
    iD_kgm2,
    kTotal_N_m,
    cTotal_Ns_m,
    kLeg_N_m,
    cLeg_Ns_m,
    kArm_N_m,
    cArm_Ns_m,
    fLeg0_N,
    fArm0_N,
    aLeg_m,
    aArm_m,
    bLeg_m,
    bArm_m,
    unloadedLegStretch_m,
    unloadedArmStretch_m,
  };
}

/** Distance from the frame centre forward to the rider centre, x_d - x_b [m]. */
export function computeRiderFrameLever_m(riderMass_kg: number, wheelSetup: WheelSetupId): number {
  const geom = getFrameGeometry(wheelSetup);
  const rearX_m = geom.pAxle0.x * M_PER_MM;
  const frontMass_kg = computeSprungMass_kg('front', riderMass_kg, wheelSetup);
  const total_kg = frontMass_kg + computeSprungMass_kg('rear', riderMass_kg, wheelSetup);
  const sprungCgX_m = rearX_m + (frontMass_kg / total_kg) * geom.wheelbase_mm * M_PER_MM;
  const { xD_m, xB_m } = computeRiderBodyParams(total_kg, sprungCgX_m, riderMass_kg);
  return xD_m - xB_m;
}

/**
 * Zero-allocation evaluation of unilateral leg and bilateral arm spring-damper forces [N].
 */
export function evaluateRiderForcesInto(
  params: RiderBodyParams,
  zB_m: number,
  thetaB_rad: number,
  vB_mps: number,
  omegaB_radps: number,
  zD_m: number,
  phiD_rad: number,
  vD_mps: number,
  omegaD_radps: number,
  out: MutableRiderForces,
): void {
  const deltaLeg_m = (zD_m + params.bLeg_m * phiD_rad) - (zB_m + params.aLeg_m * thetaB_rad);
  const deltaDotLeg_mps =
    (vD_mps + params.bLeg_m * omegaD_radps) - (vB_mps + params.aLeg_m * omegaB_radps);
  const fLeg_N = Math.max(
    0,
    params.fLeg0_N - params.kLeg_N_m * deltaLeg_m - params.cLeg_Ns_m * deltaDotLeg_mps,
  );

  const deltaArm_m = (zD_m + params.bArm_m * phiD_rad) - (zB_m + params.aArm_m * thetaB_rad);
  const deltaDotArm_mps =
    (vD_mps + params.bArm_m * omegaD_radps) - (vB_mps + params.aArm_m * omegaB_radps);
  const fArm_N =
    params.fArm0_N - params.kArm_N_m * deltaArm_m - params.cArm_Ns_m * deltaDotArm_mps;

  out.fLeg_N = fLeg_N;
  out.fArm_N = fArm_N;
  out.deltaLeg_m = deltaLeg_m;
  out.deltaDotLeg_mps = deltaDotLeg_mps;
  out.deltaArm_m = deltaArm_m;
  out.deltaDotArm_mps = deltaDotArm_mps;
}

/**
 * Compute rider heave z_d [m] and pitch phi_d [rad] at unloaded limb equilibrium
 * (F_leg = 0, F_arm = 0) above an airborne frame at (z_b, theta_b) for free-fall drop initialization.
 */
export function computeUnloadedRiderPose(
  params: RiderBodyParams,
  zB_m: number,
  thetaB_rad: number,
): { readonly zD_m: number; readonly phiD_rad: number } {
  const contactSpanX_m = RIDER_BAR_X_M - RIDER_PEDAL_X_M;
  const phiD_rad =
    thetaB_rad + (params.unloadedArmStretch_m - params.unloadedLegStretch_m) / contactSpanX_m;
  const zD_m =
    zB_m + params.aLeg_m * thetaB_rad + params.unloadedLegStretch_m - params.bLeg_m * phiD_rad;
  return { zD_m, phiD_rad };
}

/**
 * Stored elastic potential energy in the unilateral leg spring and bilateral arm spring [J]
 * relative to their zero-force unloaded lengths, for coupled post-landing energy decay checks.
 */
export function evaluateRiderPotentialEnergy(
  params: RiderBodyParams,
  zB_m: number,
  thetaB_rad: number,
  zD_m: number,
  phiD_rad: number,
): number {
  const deltaLeg_m = (zD_m + params.bLeg_m * phiD_rad) - (zB_m + params.aLeg_m * thetaB_rad);
  const deltaArm_m = (zD_m + params.bArm_m * phiD_rad) - (zB_m + params.aArm_m * thetaB_rad);

  const legComp_m = Math.max(0, params.unloadedLegStretch_m - deltaLeg_m);
  const uLeg_J = 0.5 * params.kLeg_N_m * legComp_m * legComp_m;

  const armDisp_m = deltaArm_m - params.unloadedArmStretch_m;
  const uArm_J = 0.5 * params.kArm_N_m * armDisp_m * armDisp_m;

  return uLeg_J + uArm_J;
}
