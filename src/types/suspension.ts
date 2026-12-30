/**
 * Frozen Suspension Domain Types & Branded SI Units (M1-02)
 * Source of Truth: implementation_plan.md §2.1, §2.5, §2.6, §2.9, §3.3
 */

declare const __brand: unique symbol;

export type Brand<T, B extends string> = T & { readonly [__brand]: B };

// Branded SI & MTB Engineering Unit Types
export type Meters = Brand<number, 'm'>;
export type Millimeters = Brand<number, 'mm'>;
export type Seconds = Brand<number, 's'>;
export type MetersPerSecond = Brand<number, 'm/s'>;
export type Kilograms = Brand<number, 'kg'>;
export type Newtons = Brand<number, 'N'>;
export type Pascals = Brand<number, 'Pa'>;
export type Psi = Brand<number, 'psi'>;
export type LbPerIn = Brand<number, 'lb/in'>;
export type NewtonsPerMeter = Brand<number, 'N/m'>;
export type NewtonSecondsPerMeter = Brand<number, 'N*s/m'>;
export type Radians = Brand<number, 'rad'>;
export type GForce = Brand<number, 'g'>;
export type CubicCentimeters = Brand<number, 'cc'>;
export type SquareMillimeters = Brand<number, 'mm^2'>;
export type Percent = Brand<number, '%'>;
export type Hertz = Brand<number, 'Hz'>;

// Platform, Damper & Operating Mode Identifiers
export type SuspensionPlatformId = 'fox38' | 'floatX2' | 'superDeluxeCoil';
export type DamperVariantId = 'grip2' | 'gripX2' | 'floatX2TwinTube' | 'rc2t';
export type SuspensionEnd = 'front' | 'rear';
export type SpringType = 'air' | 'coil';
export type SimulationMode = 'trailRun' | 'liveDrop' | 'liveDyno';
export type ViewportMode = 'fullBike' | 'isolated';
export type MechanicalRigMode = 'inFrame' | 'directBench';
export type WheelSetupId = '29er' | 'mullet';
export type HboPosition = 1 | 2 | 3 | 4 | 5;

export type VerificationTag = 'VERIFIED_OEM' | 'VERIFIED' | 'CALIBRATED_ESTIMATE';

export interface ClickDialSpec {
  readonly minClicksOut: 0;
  readonly maxClicksOut: number;
  readonly defaultClicksOut: number;
  /** Optional discrete detent labels (e.g. RC2T -2, -1, 0, +1, +2) */
  readonly detentLabels?: readonly string[];
  readonly label: string;
}

export interface DamperChannelEnvelope {
  readonly open_Ns_m: number;
  readonly base_Ns_m: number;
  readonly closed_Ns_m: number;
  readonly kneeOpen_mps: number;
  readonly kneeClosed_mps: number;
}

export interface FixedDamperChannelEnvelope {
  readonly fixed_Ns_m: number;
  readonly knee_mps: number;
}

export interface AirSpringSpec {
  readonly type: 'air';
  readonly displayName: string;
  readonly minPsi: number;
  readonly maxPsi: number;
  readonly defaultPsi75kg: number;
  readonly minTokens: number;
  readonly maxTokens: number;
  readonly defaultTokens: number;
  readonly tokenVolume_cc: number;
  readonly boreDiameter_mm: number;
  readonly posArea_mm2: number;
  readonly negArea_mm2: number;
  readonly basePosVolume_cc: number;
  readonly initNegVolume_cc: number;
  readonly dimpleEqStroke_mm: number;
  readonly gammaStatic: number;
  readonly gammaDynamic: number;
  readonly negAreaTag: VerificationTag;
  readonly volumeTag: VerificationTag;
}

export interface CoilSpringSpec {
  readonly type: 'coil';
  readonly displayName: string;
  readonly availableRates_lbIn: readonly number[];
  readonly defaultRate75kg_lbIn: number;
  readonly minPreloadTurns: number;
  readonly maxPreloadTurns: number;
  readonly defaultPreloadTurns: number;
  readonly pitch_mmPerTurn: number;
  /** Damper reservoir charge, gauge [PSI]. Pushes the damper shaft outward at every stroke. */
  readonly reservoirGasPressure_psi: number;
  /** Damper shaft diameter the reservoir gas acts on [mm]. Not covered by `verification`: see the tag on its value. */
  readonly damperShaftDiameter_mm: number;
  readonly verification: VerificationTag;
}

export interface HboSpec {
  readonly positions: 5;
  readonly defaultPosition: HboPosition;
  /** Stroke fraction where HBO engages (0.80 = final 20% of stroke) */
  readonly onsetFraction: number;
  /** Active needle cup depth in meters (0.013 m for 65 mm stroke) */
  readonly activeLength_m: number;
  /** Velocity-squared damping coefficients for Positions 1..5 [N*s/m] */
  readonly coeffsByPosition_Ns_m: readonly [number, number, number, number, number];
  readonly verification: VerificationTag;
}

export interface EndStopAndFrictionSpec {
  readonly bottomOutStart_m: number;
  readonly kBo_N_m2: number;
  readonly cBo_Ns_m2: number;
  readonly kTo_N_m2: number;
  readonly cTo_Ns_m2: number;
  readonly sealBreakaway_N: number;
  readonly sealDynamic_N: number;
  /** PTFE stanchion bushing Coulomb coefficient (0.05 for fork, 0 for rear shocks) */
  readonly bushingMu: number;
  readonly vFric_mps: number;
  readonly vBreakaway_mps: number;
  readonly verification: VerificationTag;
}

export interface DamperSpec {
  readonly variantId: DamperVariantId;
  readonly displayName: string;
  readonly lsc: ClickDialSpec;
  readonly hsc: ClickDialSpec;
  readonly lsr: ClickDialSpec;
  /** Null when HSR is a non-adjustable fixed factory shim stack (RS Super Deluxe RC2T) */
  readonly hsr: ClickDialSpec | null;
  /** Non-null only for RS Super Deluxe Coil RC2T 5-position HBO */
  readonly hbo: HboSpec | null;
  readonly lscEnvelope: DamperChannelEnvelope;
  readonly hscEnvelope: DamperChannelEnvelope;
  readonly lsrEnvelope: DamperChannelEnvelope;
  readonly hsrEnvelope: DamperChannelEnvelope | FixedDamperChannelEnvelope;
  readonly kneeBlend_mps: number;
  readonly crossTalkKappa: number;
  readonly verification: VerificationTag;
}

export interface SuspensionModelSpec {
  readonly id: SuspensionPlatformId;
  readonly displayName: string;
  readonly end: SuspensionEnd;
  readonly maxStroke_m: number;
  readonly eyeToEye_m: number | null;
  readonly defaultDamperVariantId: DamperVariantId;
  readonly availableDamperVariants: readonly DamperVariantId[];
  readonly dampers: Readonly<Partial<Record<DamperVariantId, DamperSpec>>>;
  readonly spring: AirSpringSpec | CoilSpringSpec;
  readonly endStops: EndStopAndFrictionSpec;
  readonly dynoAmplitudeRange_m: readonly [number, number];
}

export interface GlobalChassisSpec {
  readonly hta_deg: number;
  readonly hta_rad: number;
  readonly wheelbase_m: number;
  readonly chainstay_m: number;
  readonly bbDrop_m: number;
  readonly bikeMass_kg: number;
  readonly defaultRiderMass_kg: number;
  readonly gearMass_kg: number;
  readonly riderMassMin_kg: number;
  readonly riderMassMax_kg: number;
  readonly weightSplitFront: number;
  readonly weightSplitRear: number;
  readonly unsprungMassFront_kg: number;
  readonly unsprungMassRear_kg: number;
  readonly tyreStiffnessFront_N_m: number;
  readonly tyreStiffnessRear_N_m: number;
  readonly tyreDampingFront_Ns_m: number;
  readonly tyreDampingRear_Ns_m: number;
  readonly gravity_mps2: number;
  readonly atmosphericPressure_Pa: number;
}

export interface SuspensionTuningParams {
  readonly platformId: SuspensionPlatformId;
  readonly damperVariantId: DamperVariantId;
  readonly riderMass_kg: number;
  /** Air spring gauge pressure [PSI] (ignored for coil) */
  readonly airPsi: number;
  /** Air volume spacer token count (ignored for coil) */
  readonly volumeTokens: number;
  /** Steel coil spring rate [lb/in] (ignored for air) */
  readonly coilRate_lbIn: number;
  /** Coil preload collar turns [2.0..5.0] (ignored for air) */
  readonly coilPreloadTurns: number;
  /** Clicks out from fully closed (0 = closed/firmest) */
  readonly lscClicksOut: number;
  readonly hscClicksOut: number;
  readonly lsrClicksOut: number;
  readonly hsrClicksOut: number;
  /** 5-position Hydraulic Bottom Out dial (RS Super Deluxe RC2T only) */
  readonly hboPosition: HboPosition;
  /** Mechanical linkage coupling context (decoupled from 3D viewport mode) */
  readonly rigMode: MechanicalRigMode;
  /** Wheel-setup geometry baseline (default '29er' = 29"/29", 'mullet' = 29"/27.5" MX) */
  readonly wheelSetup: WheelSetupId;
}

/** Paired front and rear tuning for full-bike solves; riderMass_kg, wheelSetup, and rigMode must match at both ends. */
export interface BikeSetupTuning {
  readonly front: SuspensionTuningParams;
  readonly rear: SuspensionTuningParams;
}

export interface ShaftForceBreakdown {
  readonly total_N: number;
  readonly spring_N: number;
  readonly endStop_N: number;
  readonly damper_N: number;
  readonly hbo_N: number;
  readonly friction_N: number;
}
