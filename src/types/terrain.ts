/**
 * Frozen Terrain & Operating Mode Input Contracts (M1-02)
 * Source of Truth: implementation_plan.md §2.2, §2.3
 */

export type TrailScenarioId =
  | 'brakingBumps'
  | 'squareEdgeHits'
  | 'bigDrop'
  | 'bermsGOuts'
  | 'mixedEnduro'
  | 'rockGarden'
  | 'slopedDrop'
  | 'jumpLine';

export interface TrailScenarioMeta {
  readonly id: TrailScenarioId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly duration_s: number;
  readonly defaultSpeed_mps: number;
  readonly minSpeed_mps: number;
  readonly maxSpeed_mps: number;
}

export interface TerrainSample {
  /** Terrain elevation z_r(d) in meters (+Z upward) */
  readonly elevation_m: number;
  /** Time derivative dz_r/dt in m/s (after contact-patch envelope filter) */
  readonly velocity_mps: number;
  /** External G-load channel g_ext(t) in dimensionless g units */
  readonly externalG: number;
}

export interface PedallingConfig {
  /** Mean crank torque applied by the rider [N*m] (#91) */
  readonly meanCrankTorque_Nm: number;
  /** Crank cadence [RPM] (#91) */
  readonly cadence_rpm: number;
}

export interface TrailRunConfig {
  readonly scenarioId: TrailScenarioId;
  readonly riderSpeed_mps: number;
  /** Optional pedalling torque/cadence input (#91) */
  readonly pedalling?: PedallingConfig;
}

export interface LiveDropConfig {
  /** Free-fall drop height in meters [0.5 .. 2.0 m] */
  readonly dropHeight_m: number;
}

export interface LiveDynoConfig {
  /** Sinusoidal shaker frequency [0.5 .. 15.0 Hz] */
  readonly frequency_Hz: number;
  /** Sinusoidal shaker half-stroke amplitude in meters */
  readonly amplitude_m: number;
  /** Mid-stroke operating bias fraction (default 0.40 = 40% stroke) */
  readonly midStrokeBiasFraction: number;
}
