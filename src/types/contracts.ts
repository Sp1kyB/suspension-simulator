/**
 * Frozen Shared Interfaces, 2-DOF/4-DOF Extension Ports & Worker RPC Contracts (M1-02)
 * Source of Truth: implementation_plan.md §1.2, §3.2, §3.3
 *
 * RULE: Do not modify files in src/types/** without explicit user approval once M1-02 is locked.
 */

export * from './suspension';
export * from './terrain';
export * from './telemetry';

import type {
  ShaftForceBreakdown,
  SuspensionPlatformId,
  SuspensionTuningParams,
} from './suspension';
import type {
  LiveDropConfig,
  LiveDynoConfig,
  TrailRunConfig,
} from './terrain';
import type {
  HorstLinkPivots,
  LiveTelemetryPacket,
  RunKpiSummary,
  StaticCurveData,
  StaticSagResult,
  TelemetrySampleCursor,
  TelemetrySlab,
} from './telemetry';

// ============================================================================
// 1. 2-DOF -> 4-DOF Clean Upgrade Boundary Ports (§3.3)
// ============================================================================

/** Component-level 1D shaft port (unchanged between 2-DOF and 4-DOF). */
export interface SuspensionShaftPort {
  readonly id: SuspensionPlatformId;
  readonly maxStroke_m: number;
  evaluateShaftForces(
    stroke_m: number,
    shaftVel_mps: number,
    normalLoad_N: number,
  ): ShaftForceBreakdown;
}

export interface KinematicsEvalResult {
  readonly stroke_m: number;
  readonly shaftVel_mps: number;
  /** Instantaneous motion ratio d(deltaZw)/ds */
  readonly motionRatio: number;
  readonly rockerAngle_rad: number;
  readonly pivots2D_mm?: HorstLinkPivots;
}

/** Geometric transmission adapter mapping chassis/wheel compression <-> 1D shaft state. */
export interface FrameKinematicsPort {
  solveFromWheelCompression(
    deltaZw_m: number,
    deltaZwVel_mps: number,
  ): KinematicsEvalResult;
  solveWheelTravelFromStroke(stroke_m: number): number;
}

/**
 * Pluggable chassis dynamics integrator.
 * - MVP 2-DOF: state = [z_s, v_s, z_u, v_u]
 * - Future 4-DOF: state = [z_cg, v_cg, pitch_rad, omega_pitch, z_uf, v_uf, z_ur, v_ur]
 */
export interface ChassisDynamicsSolver {
  readonly dof: 2 | 4;
  stepRK4(t_s: number, dt_s: number): void;
  writeTelemetrySample(out: TelemetrySampleCursor): void;
}

// ============================================================================
// 2. Web Worker Typed RPC Protocol (§1.2, §3.2)
// ============================================================================

export type WorkerRequest =
  | {
      readonly type: 'PRECOMPUTE_RUN';
      readonly requestId: number;
      readonly tuning: SuspensionTuningParams;
      readonly trail: TrailRunConfig;
    }
  | {
      readonly type: 'START_LIVE';
      readonly requestId: number;
      readonly mode: 'liveDrop' | 'liveDyno';
      readonly tuning: SuspensionTuningParams;
      readonly drop?: LiveDropConfig;
      readonly dyno?: LiveDynoConfig;
    }
  | {
      readonly type: 'STOP_LIVE';
    }
  | {
      readonly type: 'PATCH_PARAMS';
      readonly tuning: SuspensionTuningParams;
      readonly dyno?: LiveDynoConfig;
    }
  | {
      readonly type: 'TRIGGER_DROP';
      readonly dropHeight_m: number;
    };

export type WorkerResponse =
  | {
      readonly type: 'RUN_COMPLETE';
      readonly requestId: number;
      readonly staticSag: StaticSagResult;
      readonly kpis: RunKpiSummary;
      readonly curves: StaticCurveData;
      readonly slab: TelemetrySlab;
      readonly computeTime_ms: number;
    }
  | {
      readonly type: 'LIVE_TICK';
      readonly staticSag: StaticSagResult;
      readonly curves: StaticCurveData;
      readonly packet: LiveTelemetryPacket;
    }
  | {
      readonly type: 'ERROR';
      readonly requestId?: number;
      readonly message: string;
    };
