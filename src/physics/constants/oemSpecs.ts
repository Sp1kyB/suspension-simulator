/**
 * Verified OEM Physics Constants, Unit Conversions & Rider-Weight Interpolators (M2-01)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.1, §2.2, §2.6, §2.9 (Tables A, B, C)
 */

import {
  GLOBAL_CHASSIS_SPEC,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../../data/models';
import type {
  DamperChannelEnvelope,
  DamperSpec,
  DamperVariantId,
  GlobalChassisSpec,
  SuspensionEnd,
  SuspensionModelSpec,
  SuspensionPlatformId,
  VerificationTag,
  WheelSetupId,
} from '../../types/contracts';

// Re-export frozen data tables so physics modules import exclusively from physics/constants
export {
  GLOBAL_CHASSIS_SPEC,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
};

// ============================================================================
// SI Unit Conversion Constants (§2.1)
// ============================================================================

export const PA_PER_PSI = 6894.75729;
export const N_PER_M_PER_LB_IN = 175.126835;
export const LB_PER_KG = 2.2046226218;
export const M3_PER_CC = 1e-6;
export const M2_PER_MM2 = 1e-6;
export const M_PER_MM = 1e-3;
export const DEG_TO_RAD = Math.PI / 180;
export const GRAVITY_MPS2 = GLOBAL_CHASSIS_SPEC.gravity_mps2; // 9.80665 m/s^2
export const ATMOSPHERIC_PRESSURE_PA = GLOBAL_CHASSIS_SPEC.atmosphericPressure_Pa; // 101,325 Pa

/** Maximum shock/fork shaft speed clamp for RK4 numerical safety (§2.8) */
export const MAX_SHAFT_SPEED_MPS = 25.0;

/** Stroke fraction beyond which the gas law is held constant (§2.5A, #165): past every end stop [CALIBRATED ESTIMATE] */
export const AIR_STROKE_CLAMP_FRACTION = 1.05;

/** Softplus tyre contact transition width [m] = 0.25 mm (§2.4) */
export const TYRE_CONTACT_EPS_M = 2.5e-4;

// ============================================================================
// Sprung Rider Body & Separated Frame Constants (M6-03, full-bike-rider-terrain.md §4)
// ============================================================================

/** Fraction of kitted rider mass (m_rider + m_gear) carried on sprung legs & arms; remainder (feet/lower legs) moves with frame [CALIBRATED ESTIMATE] */
export const RIDER_SPRUNG_MASS_FRACTION = 0.943;

/** Reference sprung rider mass [kg] at default 75 kg rider + 3.5 kg gear (~74.0 kg) for pitch-inertia scaling [CALIBRATED ESTIMATE] */
export const RIDER_REF_MASS_KG = 74.0;

/** Standing rider vertical natural frequency with bent legs [Hz] (standing-body literature: 2–3 Hz) [CALIBRATED ESTIMATE] */
export const RIDER_NATURAL_FREQ_HZ = 2.75;

/** Standing rider vertical damping ratio [-] [CALIBRATED ESTIMATE] */
export const RIDER_DAMPING_RATIO = 0.35;

/** Leg share of total rider vertical stiffness and damping [-] [CALIBRATED ESTIMATE] */
export const RIDER_LEG_SHARE = 0.85;

/** Arm share of total rider vertical stiffness and damping [-] [CALIBRATED ESTIMATE] */
export const RIDER_ARM_SHARE = 0.15;

/** Pedal longitudinal position relative to bottom bracket [m] (+ forward) [CALIBRATED ESTIMATE] */
export const RIDER_PEDAL_X_M = 0.0;

/** Handlebar grip longitudinal position relative to bottom bracket [m] (+ forward) [CALIBRATED ESTIMATE] */
export const RIDER_BAR_X_M = 0.50;

/** Rider pitch moment of inertia about rider CG at RIDER_REF_MASS_KG [kg*m^2]; scales linearly with m_d / RIDER_REF_MASS_KG [CALIBRATED ESTIMATE] */
export const RIDER_REF_INERTIA_KGM2 = 8.0;

/** Longitudinal CG of frame + feet (without wheels) relative to bottom bracket [m] (+ forward) [CALIBRATED ESTIMATE] */
export const FRAME_CG_X_M = 0.15;

/** Pitch moment of inertia of frame + feet (without wheels) about FRAME_CG_X_M [kg*m^2] [CALIBRATED ESTIMATE] */
export const FRAME_PITCH_INERTIA_KGM2 = 0.9;

// ============================================================================
// Brake & Chain Forces at the Contact Patches (#91)
// ============================================================================

/** Height of the bike-and-rider centre of mass above the ground [m], as used by the v1.1.0 physics review [CALIBRATED ESTIMATE] */
export const COMBINED_CG_HEIGHT_M = 1.1;

/** Steady braking on the Braking Bumps course [g]; gravity on a 17 degree descent balances it at constant speed [CALIBRATED ESTIMATE] */
export const BRAKING_DECEL_G = 0.3;

/** Front brake's share of the total braking force [-] [CALIBRATED ESTIMATE] */
export const BRAKE_FRONT_SHARE = 0.65;

/** Most a tyre can push along loose ground, as a fraction of its vertical load [-] [CALIBRATED ESTIMATE] */
export const TYRE_GRIP_COEFFICIENT = 0.7;

/** Chainring and rear cog teeth used for anti-squat geometry (#91) [CALIBRATED ESTIMATE] */
export const CHAINRING_TEETH = 32;
export const REAR_COG_TEETH = 21;

/** Standard 12-speed MTB cassette cogs [teeth] with 10T standard top cog; used to match pedalling cadence to trail speed (#91) [CALIBRATED ESTIMATE] */
export const CASSETTE_COG_TEETH: readonly number[] = [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52];

/** Standard trail/descent top cog teeth (owner-specified 10T) [CALIBRATED ESTIMATE] */
export const PEDAL_DRIVE_COG_TEETH = 10;

/** Smooth C^1 freehub engagement band below geared target wheel speed; strictly zero drive above 1.0x target [rad/s] [CALIBRATED ESTIMATE] */
export const FREEHUB_ENGAGE_BAND_RADPS = 1.0;

/** Default rolling speed as a fraction of geared target speed when pedalling is invoked standalone without a trail scenario [-] [CALIBRATED ESTIMATE] */
export const STANDALONE_PEDAL_SPEED_RATIO = 0.80;

/** Ratio of brake demand to static grip (mu * 0.5 * m_total * g) above which caliper modulation saturates into full skid lock-up [-] (T-10) [CALIBRATED ESTIMATE] */
export const BRAKE_LOCKUP_DEMAND_FACTOR = 1.2;

/** Bicycle chain pitch, 1/2 inch [mm] */
export const CHAIN_PITCH_MM = 12.7;

/** Rotational inertia of one 29" trail/enduro wheel + tyre + rotor/cassette about its axle [kg*m^2] (T-10 / #125) [CALIBRATED ESTIMATE] */
export const WHEEL_INERTIA_29_KGM2 = 0.145;

/** Rotational inertia of one 27.5" trail/enduro wheel + tyre + rotor/cassette about its axle [kg*m^2] (T-10 / T-11) [CALIBRATED ESTIMATE] */
export const WHEEL_INERTIA_275_KGM2 = 0.125;

/** Normalised longitudinal tyre slip stiffness C_kappa / F_z (initial traction slope per unit load) [1] (T-10 / #125) [CALIBRATED ESTIMATE] */
export const TYRE_LONGITUDINAL_STIFFNESS_FACTOR = 12.0;

/** Low-speed regularisation floor for longitudinal slip denominator max(|v|, |omega*R|, v_reg) [m/s] (T-10 / #125) [CALIBRATED ESTIMATE] */
export const WHEEL_SLIP_REG_SPEED_MPS = 0.5;

/** Effective lever height of the rider's sprung CG above the sloping pedal-to-bar bracing line for horizontal braking inertia (F-04 / #91) [m] [CALIBRATED ESTIMATE] */
export const RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M = 0.20;

// ============================================================================
// Wheel-Setup Chassis Profiles — Table A (§2.9, ADR-P7, T-11 / #131)
// ============================================================================

export interface WheelSetupChassisProfile {
  readonly id: WheelSetupId;
  readonly label: string;
  readonly referenceFrame: string;
  readonly hta_deg: number;
  readonly hta_rad: number;
  readonly wheelbase_m: number;
  readonly chainstay_m: number;
  readonly bbDrop_m: number;
  readonly bbHeight_m: number;
  readonly frontWheelRadius_m: number;
  readonly rearWheelRadius_m: number;
  readonly wheelInertiaFront_kgm2: number;
  readonly wheelInertiaRear_kgm2: number;
  readonly bikeMass_kg: number;
  readonly unsprungMassFront_kg: number;
  readonly unsprungMassRear_kg: number;
  readonly weightSplitFront: number;
  readonly weightSplitRear: number;
  readonly tyreStiffnessFront_N_m: number;
  readonly tyreStiffnessRear_N_m: number;
  readonly tyreDampingFront_Ns_m: number;
  readonly tyreDampingRear_Ns_m: number;
  readonly verification: VerificationTag;
}

export const WHEEL_SETUP_CHASSIS_PROFILES: Readonly<Record<WheelSetupId, WheelSetupChassisProfile>> = {
  '29er': {
    id: '29er',
    label: '29er (29" / 29")',
    referenceFrame: 'Standard 4-Bar Horst-Link Enduro (29er, Size L)',
    hta_deg: GLOBAL_CHASSIS_SPEC.hta_deg, // 63.9° [CALIBRATED ESTIMATE] generic Size L enduro (#90)
    hta_rad: GLOBAL_CHASSIS_SPEC.hta_rad,
    wheelbase_m: GLOBAL_CHASSIS_SPEC.wheelbase_m, // 1.266 m [CALIBRATED ESTIMATE] (#90)
    chainstay_m: GLOBAL_CHASSIS_SPEC.chainstay_m, // 0.440 m [CALIBRATED ESTIMATE] (#90)
    bbDrop_m: GLOBAL_CHASSIS_SPEC.bbDrop_m, // 0.028 m [CALIBRATED ESTIMATE] (#90)
    bbHeight_m: 0.344, // 0.372 - 0.028 = 0.344 m
    frontWheelRadius_m: 0.372, // [VERIFIED] 29" trail/enduro tyre outer radius
    rearWheelRadius_m: 0.372, // [VERIFIED]
    wheelInertiaFront_kgm2: WHEEL_INERTIA_29_KGM2, // [CALIBRATED ESTIMATE] (T-10)
    wheelInertiaRear_kgm2: WHEEL_INERTIA_29_KGM2, // [CALIBRATED ESTIMATE] (T-10)
    bikeMass_kg: GLOBAL_CHASSIS_SPEC.bikeMass_kg, // 15.5 kg [VERIFIED]
    unsprungMassFront_kg: GLOBAL_CHASSIS_SPEC.unsprungMassFront_kg, // 3.85 kg [VERIFIED]
    unsprungMassRear_kg: GLOBAL_CHASSIS_SPEC.unsprungMassRear_kg, // 5.35 kg [VERIFIED]
    weightSplitFront: GLOBAL_CHASSIS_SPEC.weightSplitFront, // 0.39 [CALIBRATED ESTIMATE]
    weightSplitRear: GLOBAL_CHASSIS_SPEC.weightSplitRear, // 0.61 [CALIBRATED ESTIMATE]
    tyreStiffnessFront_N_m: GLOBAL_CHASSIS_SPEC.tyreStiffnessFront_N_m, // 85,000 N/m [CALIBRATED ESTIMATE] (T-08)
    tyreStiffnessRear_N_m: GLOBAL_CHASSIS_SPEC.tyreStiffnessRear_N_m, // 95,000 N/m [CALIBRATED ESTIMATE] (T-08)
    tyreDampingFront_Ns_m: GLOBAL_CHASSIS_SPEC.tyreDampingFront_Ns_m, // 165 N*s/m [CALIBRATED ESTIMATE]
    tyreDampingRear_Ns_m: GLOBAL_CHASSIS_SPEC.tyreDampingRear_Ns_m, // 195 N*s/m [CALIBRATED ESTIMATE]
    verification: 'CALIBRATED_ESTIMATE',
  },
  mullet: {
    id: 'mullet',
    label: 'Mullet / MX (29" / 27.5")',
    referenceFrame: 'Standard 4-Bar Horst-Link Enduro (Mullet, Size L)',
    hta_deg: 63.9, // [CALIBRATED ESTIMATE] standard Size L enduro HTA
    hta_rad: 63.9 * DEG_TO_RAD,
    wheelbase_m: 1.269, // [CALIBRATED ESTIMATE] standard Size L mullet enduro wheelbase
    chainstay_m: 0.435, // [CALIBRATED ESTIMATE] offset preserving 344 mm BB height with 27.5" rear wheel
    bbDrop_m: 0.009, // [CALIBRATED ESTIMATE] rear axle +9 mm vs BB to preserve 344 mm BB height
    bbHeight_m: 0.344, // 0.353 - 0.009 = 0.344 m
    frontWheelRadius_m: 0.372, // [VERIFIED] 29" front
    rearWheelRadius_m: 0.353, // [CALIBRATED ESTIMATE] 27.5" rear (~19 mm smaller)
    wheelInertiaFront_kgm2: WHEEL_INERTIA_29_KGM2, // [CALIBRATED ESTIMATE] (T-10)
    wheelInertiaRear_kgm2: WHEEL_INERTIA_275_KGM2, // [CALIBRATED ESTIMATE] (T-10 / T-11)
    bikeMass_kg: 15.35, // [CALIBRATED ESTIMATE] -0.15 kg rear wheel/tyre delta
    unsprungMassFront_kg: 3.85, // [VERIFIED]
    unsprungMassRear_kg: 5.20, // [CALIBRATED ESTIMATE] -0.15 kg 27.5" wheel/tyre
    weightSplitFront: 0.39, // [CALIBRATED ESTIMATE]
    weightSplitRear: 0.61, // [CALIBRATED ESTIMATE]
    tyreStiffnessFront_N_m: 85_000, // [CALIBRATED ESTIMATE] (T-08)
    tyreStiffnessRear_N_m: 95_000, // [CALIBRATED ESTIMATE] (T-08)
    tyreDampingFront_Ns_m: 165, // [CALIBRATED ESTIMATE]
    tyreDampingRear_Ns_m: 195, // [CALIBRATED ESTIMATE]
    verification: 'CALIBRATED_ESTIMATE',
  },
  '27.5': {
    id: '27.5',
    label: '27.5" (27.5" / 27.5")',
    referenceFrame: 'Standard 4-Bar Horst-Link Enduro (27.5", Size L)',
    hta_deg: 63.9, // [CALIBRATED ESTIMATE] standard Size L enduro HTA
    hta_rad: 63.9 * DEG_TO_RAD,
    wheelbase_m: 1.255, // [CALIBRATED ESTIMATE] Size L 27.5" enduro wheelbase w/ shorter 27.5" fork A2C (T-11)
    chainstay_m: 0.435, // [CALIBRATED ESTIMATE] 435 mm CS preserving 344 mm BB height with 27.5" rear wheel
    bbDrop_m: 0.009, // [CALIBRATED ESTIMATE] axles +9 mm vs BB to preserve 344 mm BB height
    bbHeight_m: 0.344, // 0.353 - 0.009 = 0.344 m
    frontWheelRadius_m: 0.353, // [CALIBRATED ESTIMATE] 27.5" front (~19 mm smaller)
    rearWheelRadius_m: 0.353, // [CALIBRATED ESTIMATE] 27.5" rear (~19 mm smaller)
    wheelInertiaFront_kgm2: WHEEL_INERTIA_275_KGM2, // [CALIBRATED ESTIMATE] (T-10 / T-11)
    wheelInertiaRear_kgm2: WHEEL_INERTIA_275_KGM2, // [CALIBRATED ESTIMATE] (T-10 / T-11)
    bikeMass_kg: 15.20, // [CALIBRATED ESTIMATE] -0.30 kg front + rear 27.5" wheel/tyre delta (T-11)
    unsprungMassFront_kg: 3.70, // [CALIBRATED ESTIMATE] -0.15 kg 27.5" front wheel/tyre (T-11)
    unsprungMassRear_kg: 5.20, // [CALIBRATED ESTIMATE] -0.15 kg 27.5" rear wheel/tyre
    weightSplitFront: 0.39, // [CALIBRATED ESTIMATE]
    weightSplitRear: 0.61, // [CALIBRATED ESTIMATE]
    tyreStiffnessFront_N_m: 85_000, // [CALIBRATED ESTIMATE] (T-08)
    tyreStiffnessRear_N_m: 95_000, // [CALIBRATED ESTIMATE] (T-08)
    tyreDampingFront_Ns_m: 165, // [CALIBRATED ESTIMATE]
    tyreDampingRear_Ns_m: 195, // [CALIBRATED ESTIMATE]
    verification: 'CALIBRATED_ESTIMATE',
  },
};

/** Build a GlobalChassisSpec view for the active wheel setup. */
export function getChassisSpecForWheelSetup(wheelSetup: WheelSetupId): GlobalChassisSpec {
  const p = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
  return {
    hta_deg: p.hta_deg,
    hta_rad: p.hta_rad,
    wheelbase_m: p.wheelbase_m,
    chainstay_m: p.chainstay_m,
    bbDrop_m: p.bbDrop_m,
    bikeMass_kg: p.bikeMass_kg,
    defaultRiderMass_kg: GLOBAL_CHASSIS_SPEC.defaultRiderMass_kg,
    gearMass_kg: GLOBAL_CHASSIS_SPEC.gearMass_kg,
    riderMassMin_kg: GLOBAL_CHASSIS_SPEC.riderMassMin_kg,
    riderMassMax_kg: GLOBAL_CHASSIS_SPEC.riderMassMax_kg,
    weightSplitFront: p.weightSplitFront,
    weightSplitRear: p.weightSplitRear,
    unsprungMassFront_kg: p.unsprungMassFront_kg,
    unsprungMassRear_kg: p.unsprungMassRear_kg,
    tyreStiffnessFront_N_m: p.tyreStiffnessFront_N_m,
    tyreStiffnessRear_N_m: p.tyreStiffnessRear_N_m,
    tyreDampingFront_Ns_m: p.tyreDampingFront_Ns_m,
    tyreDampingRear_Ns_m: p.tyreDampingRear_Ns_m,
    gravity_mps2: GLOBAL_CHASSIS_SPEC.gravity_mps2,
    atmosphericPressure_Pa: GLOBAL_CHASSIS_SPEC.atmosphericPressure_Pa,
  };
}

/**
 * Compute sprung mass for a single suspension end (§2.2):
 *   m_{s,end} = (m_rider + m_gear + m_bike) * w_end - m_{u,end}
 */
export function computeSprungMass_kg(
  end: SuspensionEnd,
  riderMass_kg: number,
  wheelSetup: WheelSetupId = '29er',
): number {
  const chassis = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
  const totalMass_kg = riderMass_kg + GLOBAL_CHASSIS_SPEC.gearMass_kg + chassis.bikeMass_kg;
  if (end === 'front') {
    return totalMass_kg * chassis.weightSplitFront - chassis.unsprungMassFront_kg;
  }
  return totalMass_kg * chassis.weightSplitRear - chassis.unsprungMassRear_kg;
}

/** Compute unsprung wheel mass for a suspension end and wheel setup. */
export function getUnsprungMass_kg(
  end: SuspensionEnd,
  wheelSetup: WheelSetupId = '29er',
): number {
  const chassis = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
  return end === 'front' ? chassis.unsprungMassFront_kg : chassis.unsprungMassRear_kg;
}

/** Resolve active SuspensionModelSpec and DamperSpec safely. */
export function getDamperSpec(
  platformId: SuspensionPlatformId,
  damperVariantId?: DamperVariantId,
): { readonly model: SuspensionModelSpec; readonly damper: DamperSpec } {
  const model = SUSPENSION_MODELS[platformId];
  const resolvedId = damperVariantId ?? model.defaultDamperVariantId;
  const damper = model.dampers[resolvedId] ?? model.dampers[model.defaultDamperVariantId];
  if (!damper) {
    throw new Error(`Missing damper spec for platform="${platformId}", variant="${resolvedId}"`);
  }
  return { model, damper };
}

// ============================================================================
// Damper Click-to-Coefficient Helpers (§2.6A)
// ============================================================================

/**
 * Evaluate normalised firmness alpha in [0, 1] from clicks out from closed.
 * 0 clicks out = fully closed (alpha = 1.0); maxClicksOut = fully open (alpha = 0.0).
 */
export function clicksOutToFirmness(clicksOut: number, maxClicksOut: number): number {
  if (maxClicksOut <= 0) return 0;
  const clamped = Math.max(0, Math.min(maxClicksOut, clicksOut));
  return 1 - clamped / maxClicksOut;
}

/**
 * Interpolate a damper slope coefficient and knee speed from an envelope (§2.6A).
 * The coefficient follows open + (closed - open) * alpha^p, with p chosen per channel so the curve
 * passes through Table C's `base_Ns_m` at `baseAlpha`, the firmness of the base click setting.
 */
export function interpolateDamperChannel(
  envelope: DamperChannelEnvelope,
  alpha: number,
  baseAlpha: number,
): { readonly coeff_Ns_m: number; readonly knee_mps: number } {
  const a = Math.max(0, Math.min(1, alpha));
  const range_Ns_m = envelope.closed_Ns_m - envelope.open_Ns_m;
  const baseFraction = (envelope.base_Ns_m - envelope.open_Ns_m) / range_Ns_m;
  const exponent = Math.log(baseFraction) / Math.log(baseAlpha);
  if (!(exponent > 0 && Number.isFinite(exponent))) {
    throw new Error('Damper base setting must lie strictly between fully open and fully closed');
  }
  const coeff_Ns_m = envelope.open_Ns_m + range_Ns_m * Math.pow(a, exponent);
  const knee_mps =
    envelope.kneeOpen_mps + (envelope.kneeClosed_mps - envelope.kneeOpen_mps) * a;
  return { coeff_Ns_m, knee_mps };
}

/** Blow-off force of the RC2T climb lever's Threshold platform at the shaft (T-12) [N] [CALIBRATED ESTIMATE] */
export const CLIMB_PLATFORM_FORCE_N = 600;

/** Shaft speed over which that platform builds up [m/s] [CALIBRATED ESTIMATE] */
export const CLIMB_PLATFORM_REF_SPEED_MPS = 0.03;

// ============================================================================
// Rider-Weight Baseline Lookup Interpolators (Tables B & §2.9)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Recommended baseline air pressure [PSI] scaled linearly with total kitted sprung weight
 * anchored at the 75 kg default pressure.
 * [CALIBRATED ESTIMATE] scaling law. The 75 kg anchor is [VERIFIED OEM] for the Fox 38 (89 psi)
 * and [CALIBRATED ESTIMATE] for the Float X2 (185 psi).
 */
export function recommendAirPsiForRider(
  platformId: 'fox38' | 'floatX2',
  riderMass_kg: number,
  wheelSetup: WheelSetupId = '29er',
): number {
  const model = SUSPENSION_MODELS[platformId];
  if (model.spring.type !== 'air') {
    throw new Error(`Platform "${platformId}" is not an air spring`);
  }
  const refSprung = computeSprungMass_kg(
    model.end,
    GLOBAL_CHASSIS_SPEC.defaultRiderMass_kg,
    wheelSetup,
  );
  const targetSprung = computeSprungMass_kg(model.end, riderMass_kg, wheelSetup);
  const scaled = model.spring.defaultPsi75kg * (targetSprung / refSprung);
  return Math.round(clamp(scaled, model.spring.minPsi, model.spring.maxPsi));
}

/**
 * Recommended nearest OEM steel coil rate [lb/in] (50 lb/in steps) scaled with
 * total kitted rear sprung weight anchored at 350 lb/in for a 75 kg rider.
 * [CALIBRATED ESTIMATE] scaling law; 350 lb/in @ 75 kg and 50 lb/in steps are [VERIFIED OEM].
 */
export function recommendCoilRateForRider(
  riderMass_kg: number,
  wheelSetup: WheelSetupId = '29er',
): number {
  const model = SUSPENSION_MODELS.superDeluxeCoil;
  if (model.spring.type !== 'coil') {
    throw new Error('Super Deluxe Coil must be a coil spring');
  }
  const refSprung = computeSprungMass_kg(
    'rear',
    GLOBAL_CHASSIS_SPEC.defaultRiderMass_kg,
    wheelSetup,
  );
  const targetSprung = computeSprungMass_kg('rear', riderMass_kg, wheelSetup);
  const idealRate = model.spring.defaultRate75kg_lbIn * (targetSprung / refSprung);

  let bestRate = model.spring.defaultRate75kg_lbIn;
  let bestErr = Infinity;
  for (const rate of model.spring.availableRates_lbIn) {
    const err = Math.abs(rate - idealRate);
    if (err < bestErr) {
      bestErr = err;
      bestRate = rate;
    }
  }
  return bestRate;
}

/**
 * Recommended damper baseline clicks out from closed for a given rider weight.
 * Anchored at the verified OEM 75 kg baseline; shifts slightly firmer for heavier riders.
 * [CALIBRATED ESTIMATE]
 */
export function recommendReboundClicksOut(
  platformId: SuspensionPlatformId,
  damperVariantId: DamperVariantId,
  riderMass_kg: number,
): number {
  const { damper } = getDamperSpec(platformId, damperVariantId);
  const deltaKg = riderMass_kg - GLOBAL_CHASSIS_SPEC.defaultRiderMass_kg;
  // ~1 click firmer per +12 kg rider weight (more spring force requires more rebound damping)
  const clickShift = Math.round(deltaKg / 12);
  return clamp(damper.lsr.defaultClicksOut - clickShift, damper.lsr.minClicksOut, damper.lsr.maxClicksOut);
}
