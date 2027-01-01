/**
 * Frozen SoA Telemetry Slab, KPI & 3D Pose Contracts (M1-02)
 * Source of Truth: implementation_plan.md §2.7, §3.2, §3.3
 */

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

/**
 * Closed-loop 4-bar Horst-link pivot coordinates in mm relative to BB = (0, 0).
 * +X forward, +Y upward.
 */
export interface HorstLinkPivots {
  readonly bb: Point2D;
  readonly main: Point2D;
  readonly rockerFrame: Point2D;
  readonly shockLower: Point2D;
  readonly horst: Point2D;
  readonly axle: Point2D;
  readonly rockerSeatstay: Point2D;
  readonly shockUpper: Point2D;
}

export interface SixBarExtraPivots {
  readonly lowerLinkFront: Point2D;
  readonly lowerLinkRear: Point2D;
  readonly clevisPivot: Point2D;
}

export const TELEMETRY_CHANNEL_NAMES = [
  'time_s',
  'stroke_m',
  'strokePct',
  'shaftVel_mps',
  'wheelTravel_m',
  'terrainZ_m',
  'sprungZ_m',
  'unsprungZ_m',
  'sprungAccG',
  'springForce_N',
  'dampingForce_N',
  'hboForce_N',
  'tyreForce_N',
  'rockerAngle_rad',
  'wheelOmega_radps',
  'tyreSlipRatio',
] as const;

export type TelemetryChannelName = (typeof TELEMETRY_CHANNEL_NAMES)[number];

export const TELEMETRY_CHANNEL_COUNT = TELEMETRY_CHANNEL_NAMES.length;

/**
 * Contiguous Struct-of-Arrays (SoA) telemetry buffer backed by a single transferable ArrayBuffer.
 * Downsampled to 500 Hz in Trail Run mode for zero-GC O(1) playback interpolation.
 */
export interface TelemetrySlab {
  readonly buffer: ArrayBuffer;
  readonly sampleCount: number;
  readonly sampleRate_Hz: number;
  readonly duration_s: number;
  readonly time_s: Float32Array;
  readonly stroke_m: Float32Array;
  readonly strokePct: Float32Array;
  readonly shaftVel_mps: Float32Array;
  readonly wheelTravel_m: Float32Array;
  readonly terrainZ_m: Float32Array;
  readonly sprungZ_m: Float32Array;
  readonly unsprungZ_m: Float32Array;
  readonly sprungAccG: Float32Array;
  readonly springForce_N: Float32Array;
  readonly dampingForce_N: Float32Array;
  readonly hboForce_N: Float32Array;
  readonly tyreForce_N: Float32Array;
  readonly rockerAngle_rad: Float32Array;
  readonly wheelOmega_radps: Float32Array;
  readonly tyreSlipRatio: Float32Array;
}

/**
 * Mutable single-frame telemetry cursor reused across 60 fps ticks (zero heap allocation).
 */
export interface TelemetrySampleCursor {
  time_s: number;
  stroke_m: number;
  strokePct: number;
  shaftVel_mps: number;
  wheelTravel_m: number;
  terrainZ_m: number;
  sprungZ_m: number;
  unsprungZ_m: number;
  sprungAccG: number;
  springForce_N: number;
  dampingForce_N: number;
  hboForce_N: number;
  tyreForce_N: number;
  rockerAngle_rad: number;
  wheelOmega_radps: number;
  tyreSlipRatio: number;
  bottomOutActive: boolean;
  airborne: boolean;
}

export const CHASSIS_CHANNEL_NAMES = [
  'time_s',
  'frameHeave_m',
  'framePitch_rad',
  'riderHeave_m',
  'riderPitch_rad',
  'frameAccG',
  'riderAccG',
] as const;

export type ChassisChannelName = (typeof CHASSIS_CHANNEL_NAMES)[number];

export const CHASSIS_CHANNEL_COUNT = CHASSIS_CHANNEL_NAMES.length;

/**
 * Contiguous SoA full-bike frame and rider chassis buffer on the shared 500 Hz sample grid (M6-01).
 */
export interface ChassisSlab {
  readonly buffer: ArrayBuffer;
  readonly sampleCount: number;
  readonly sampleRate_Hz: number;
  readonly duration_s: number;
  readonly time_s: Float32Array;
  readonly frameHeave_m: Float32Array;
  readonly framePitch_rad: Float32Array;
  readonly riderHeave_m: Float32Array;
  readonly riderPitch_rad: Float32Array;
  readonly frameAccG: Float32Array;
  readonly riderAccG: Float32Array;
}

/**
 * Mutable single-frame full-bike chassis cursor reused across 60 fps ticks (zero heap allocation).
 */
export interface ChassisSampleCursor {
  time_s: number;
  frameHeave_m: number;
  framePitch_rad: number;
  riderHeave_m: number;
  riderPitch_rad: number;
  frameAccG: number;
  riderAccG: number;
}

export interface StaticSagResult {
  readonly staticSag_m: number;
  readonly staticSagPct: number;
  readonly wheelSag_m: number;
  readonly eqSprungZ_m: number;
  readonly eqUnsprungZ_m: number;
  readonly eqShaftForce_N: number;
  readonly motionRatioAtSag: number;
}

export interface RunKpiSummary {
  readonly staticSagPct: number;
  readonly staticSag_mm: number;
  readonly peakTravelPct: number;
  readonly peakTravel_mm: number;
  readonly bottomOutCount: number;
  readonly packingDriftPct: number;
  readonly peakChassisAccG: number;
  readonly rmsChassisAccG: number;
  readonly peakTyreForce_N: number;
  readonly airborneTime_s: number;
}

export interface RiderKpiSummary {
  readonly peakRiderAccG: number;
  readonly rmsRiderAccG: number;
}

export interface StaticCurveData {
  readonly stroke_mm: Float32Array;
  readonly staticSpringForce_N: Float32Array;
  readonly dynamicSpringForce_N: Float32Array;
  readonly velocity_mps: Float32Array;
  readonly damperForce_N: Float32Array;
  readonly hboForceAt90Pct_N: Float32Array;
}

export interface EndRunResult {
  readonly staticSag: StaticSagResult;
  readonly kpis: RunKpiSummary;
  readonly curves: StaticCurveData;
  readonly slab: TelemetrySlab;
}

/**
 * Unified 3D pose snapshot read imperatively inside R3F useFrame.
 * Carries frame heave/pitch, rider heave/pitch, and both suspension ends' strokes,
 * shaft velocities, and bottom-out states. In a full-bike run chassisHeave_m follows the true terrain
 * elevation. Rider heave and pitch are relative to the frame (zero at static sag, and whenever the
 * single-end model runs).
 */
export interface BikePoseSnapshot {
  chassisHeave_m: number;
  chassisPitch_rad: number;
  frontStroke_m: number;
  rearStroke_m: number;
  rearRockerAngle_rad: number;
  rearPivots_mm?: HorstLinkPivots;
  sixBarExtraPivots_mm?: SixBarExtraPivots;
  riderHeave_m: number;
  riderPitch_rad: number;
  frontShaftVel_mps: number;
  rearShaftVel_mps: number;
  frontBottomOut: boolean;
  rearBottomOut: boolean;
}

/**
 * Compact 60 Hz streaming packet posted by the Web Worker in Live Drop / Live Dyno mode.
 */
export interface LiveTelemetryPacket {
  readonly timestamp_s: number;
  readonly latest: Readonly<TelemetrySampleCursor>;
  readonly traceSampleCount: number;
  readonly traceSlab: TelemetrySlab;
}
