/**
 * 1000/4000/8000 Hz Predictive Substepped RK4 & 2-DOF Quarter-Bike Dynamics Solver (M2-06)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §0.2, §2.2, §2.8, §3.2, §3.3
 */

import {
  TELEMETRY_CHANNEL_COUNT,
  type ChassisDynamicsSolver,
  type RunKpiSummary,
  type StaticCurveData,
  type StaticSagResult,
  type SuspensionEnd,
  type SuspensionTuningParams,
  type TelemetrySampleCursor,
  type TelemetrySlab,
  type TrailRunConfig,
} from '../../types/contracts';
import {
  type ExtendedSuspensionShaftPort,
  createMutableShaftForceBreakdown,
  createSuspensionShaftPort,
  evaluateTyreForce,
  evaluateTyrePotentialEnergy,
  TOP_OUT_BACKSTOP_START_M,
} from '../components';
import {
  GRAVITY_MPS2,
  MAX_SHAFT_SPEED_MPS,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  WHEEL_SETUP_CHASSIS_PROFILES,
  computeSprungMass_kg,
  getUnsprungMass_kg,
} from '../constants/oemSpecs';
import {
  type KinematicsAdapter,
  createKinematicsAdapterForPlatform,
  createKinematicsScratch,
} from '../kinematics';
import { type ChassisAccelerationStats, computeRunKpis } from '../kpi/computeKpis';
import { getScenarioHitWindows, sampleTerrainInto } from '../tracks/scenarios';
import { computeStaticCurves, solveStaticSag } from './staticSagSolver';

export const BASE_PHYSICS_DT_S = 0.001; // 1000 Hz
/** Substeps per base step near bumpers, HBO, tyre contact and shaft reversal [CALIBRATED ESTIMATE] */
export const STIFF_SUBSTEPS = 4;
/** Substeps per base step when a solid backstop is within reach [CALIBRATED ESTIMATE] */
export const WALL_SUBSTEPS = 8;
/** Tyre deflection half-band treated as contact transition [CALIBRATED ESTIMATE] */
export const STIFF_TYRE_BAND_M = 0.004;
/** Shaft speed half-band treated as friction reversal [CALIBRATED ESTIMATE] */
export const STIFF_SHAFT_VEL_BAND_MPS = 0.015;
/** Stroke fraction below which the top-out zone is substepped [CALIBRATED ESTIMATE] */
export const STIFF_STROKE_LOW_FRACTION = 0.04;
/** Stroke fraction above which the HBO and bumper zones are substepped [CALIBRATED ESTIMATE] */
export const STIFF_STROKE_HIGH_FRACTION = 0.78;
export const OUTPUT_SAMPLE_RATE_HZ = 500;

/** Allocate a contiguous single-ArrayBuffer SoA TelemetrySlab (16 Float32 channels). */
export function allocateTelemetrySlab(
  sampleCount: number,
  sampleRate_Hz: number,
  duration_s: number,
): TelemetrySlab {
  const bytesPerChannel = sampleCount * Float32Array.BYTES_PER_ELEMENT;
  const buffer = new ArrayBuffer(TELEMETRY_CHANNEL_COUNT * bytesPerChannel);
  const view = (idx: number) => new Float32Array(buffer, idx * bytesPerChannel, sampleCount);

  return {
    buffer,
    sampleCount,
    sampleRate_Hz,
    duration_s,
    time_s: view(0),
    stroke_m: view(1),
    strokePct: view(2),
    shaftVel_mps: view(3),
    wheelTravel_m: view(4),
    terrainZ_m: view(5),
    sprungZ_m: view(6),
    unsprungZ_m: view(7),
    sprungAccG: view(8),
    springForce_N: view(9),
    dampingForce_N: view(10),
    hboForce_N: view(11),
    tyreForce_N: view(12),
    rockerAngle_rad: view(13),
    wheelOmega_radps: view(14),
    tyreSlipRatio: view(15),
  };
}

export interface QuarterBikeSolverOptions {
  readonly disableAdaptiveSubstepping?: boolean;
  /** Optional custom terrain sampler; defaults to deterministic trail scenario sampling. */
  readonly terrainMode?: 'trail' | 'flatZero';
  readonly trailConfig?: TrailRunConfig;
}

/**
 * Pure 2-DOF Quarter-Bike dynamics solver implementing ChassisDynamicsSolver (§3.3).
 * Uses pre-allocated Float64Array registers and zero-allocation inner RK4 stages.
 * State vector y = [z_s, v_s, z_u, v_u].
 */
export class QuarterBikeSolver implements ChassisDynamicsSolver {
  public readonly dof = 2 as const;
  public readonly end: SuspensionEnd;
  public readonly maxStroke_m: number;
  public readonly shaftPort: ExtendedSuspensionShaftPort;
  public kinematics: KinematicsAdapter;
  public sprungMass_kg: number;
  public unsprungMass_kg: number;
  public kTyre_N_m: number;
  public cTyre_Ns_m: number;
  public wheelSetup: SuspensionTuningParams['wheelSetup'];

  private readonly state = new Float64Array(4); // [z_s, v_s, z_u, v_u]
  private readonly yTmp = new Float64Array(4);
  private readonly k1 = new Float64Array(4);
  private readonly k2 = new Float64Array(4);
  private readonly k3 = new Float64Array(4);
  private readonly k4 = new Float64Array(4);
  private readonly forceScratch = createMutableShaftForceBreakdown();
  private readonly kinScratch = createKinematicsScratch();
  // Terrain depends on time alone, so one sample serves every evaluation at the same instant
  private readonly terrainScratch = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  private terrainScratchTime_s = Number.NaN;

  private currentTime_s = 0;
  // Full-rate |a_s| statistics since the last setState (time-weighted, substeps vary in length)
  private accPeakAbsG = 0;
  private accSquareIntegral = 0;
  private accPrevSquare = 0;
  private accPrevTime_s = 0;
  private accStartTime_s = 0;
  private accHasSample = false;
  // Shaft/tyre kinematics of the latest derivative evaluation (stage 1 feeds substep selection)
  // [stroke_m, shaftVel_mps, shaftAcc_mps2, tyreDefl_m, tyreDeflVel_mps]
  private readonly evalScratch = new Float64Array(5);
  private disableAdaptiveSubstepping: boolean;
  private terrainMode: 'trail' | 'flatZero';
  private trailConfig: TrailRunConfig | null;

  constructor(tuning: SuspensionTuningParams, options: QuarterBikeSolverOptions = {}) {
    const model = SUSPENSION_MODELS[tuning.platformId];
    const chassis = WHEEL_SETUP_CHASSIS_PROFILES[tuning.wheelSetup];

    this.end = model.end;
    this.maxStroke_m = model.maxStroke_m;
    this.wheelSetup = tuning.wheelSetup;
    this.sprungMass_kg = computeSprungMass_kg(model.end, tuning.riderMass_kg, tuning.wheelSetup);
    this.unsprungMass_kg = getUnsprungMass_kg(model.end, tuning.wheelSetup);
    this.kTyre_N_m =
      model.end === 'front' ? chassis.tyreStiffnessFront_N_m : chassis.tyreStiffnessRear_N_m;
    this.cTyre_Ns_m =
      model.end === 'front' ? chassis.tyreDampingFront_Ns_m : chassis.tyreDampingRear_Ns_m;

    this.kinematics = createKinematicsAdapterForPlatform(
      tuning.platformId,
      tuning.rigMode,
      tuning.wheelSetup,
    );
    this.shaftPort = createSuspensionShaftPort(tuning, 'dynamic');

    this.disableAdaptiveSubstepping = options.disableAdaptiveSubstepping ?? false;
    this.terrainMode = options.terrainMode ?? (options.trailConfig ? 'trail' : 'flatZero');
    this.trailConfig = options.trailConfig ?? null;
  }

  /** Read raw state [z_s, v_s, z_u, v_u]. Returns internal buffer — do not mutate externally. */
  public getState(): Readonly<Float64Array> {
    return this.state;
  }

  public getTime_s(): number {
    return this.currentTime_s;
  }

  /** Set state explicitly [z_s, v_s, z_u, v_u] and reset time. */
  public setState(zS_m: number, vS_mps: number, zU_m: number, vU_mps: number, t_s = 0): void {
    this.state[0] = zS_m;
    this.state[1] = vS_mps;
    this.state[2] = zU_m;
    this.state[3] = vU_mps;
    this.currentTime_s = t_s;
    this.accPeakAbsG = 0;
    this.accSquareIntegral = 0;
    this.accHasSample = false;
  }

  /** Initialize resting at isothermal static sag on a given starting terrain elevation [m]. */
  public initializeAtStaticEquilibrium(
    staticSag: StaticSagResult,
    initialTerrainZ_m = 0,
  ): void {
    this.setState(
      staticSag.eqSprungZ_m + initialTerrainZ_m,
      0,
      staticSag.eqUnsprungZ_m + initialTerrainZ_m,
      0,
      0,
    );
  }

  /**
   * Hot-patch solver coefficients in-place for Live Dyno / Drop dial changes
   * without resetting state vector y = [z_s, v_s, z_u, v_u].
   */
  public patchTuning(tuning: SuspensionTuningParams): void {
    const model = SUSPENSION_MODELS[tuning.platformId];
    const chassis = WHEEL_SETUP_CHASSIS_PROFILES[tuning.wheelSetup];
    this.wheelSetup = tuning.wheelSetup;
    this.terrainScratchTime_s = Number.NaN; // the axle path follows the wheel setup
    this.sprungMass_kg = computeSprungMass_kg(model.end, tuning.riderMass_kg, tuning.wheelSetup);
    this.unsprungMass_kg = getUnsprungMass_kg(model.end, tuning.wheelSetup);
    this.kTyre_N_m =
      model.end === 'front' ? chassis.tyreStiffnessFront_N_m : chassis.tyreStiffnessRear_N_m;
    this.cTyre_Ns_m =
      model.end === 'front' ? chassis.tyreDampingFront_Ns_m : chassis.tyreDampingRear_Ns_m;
    this.kinematics = createKinematicsAdapterForPlatform(
      tuning.platformId,
      tuning.rigMode,
      tuning.wheelSetup,
    );
    this.shaftPort.patchTuning(tuning);
  }

  private sampleTerrainAt(t_s: number): void {
    if (t_s === this.terrainScratchTime_s) return;
    this.terrainScratchTime_s = t_s;
    if (this.terrainMode === 'trail' && this.trailConfig) {
      sampleTerrainInto(
        this.trailConfig.scenarioId,
        t_s,
        this.trailConfig.riderSpeed_mps,
        this.end,
        this.wheelSetup,
        this.terrainScratch,
      );
      return;
    }
    this.terrainScratch.elevation_m = 0;
    this.terrainScratch.velocity_mps = 0;
    this.terrainScratch.externalG = 0;
  }

  /**
   * Evaluate ODE derivatives dy/dt into `out` with zero heap allocations.
   */
  private evalDerivatives(y: Float64Array, t_s: number, out: Float64Array): void {
    const zS = y[0]!;
    const vS = y[1]!;
    const zU = y[2]!;
    const vU = y[3]!;

    this.sampleTerrainAt(t_s);
    const zR = this.terrainScratch.elevation_m;
    const vR = this.terrainScratch.velocity_mps;
    const gExt = this.terrainScratch.externalG;

    // 1. Unilateral non-adhesive tyre contact
    const deltaT = zR - zU;
    const deltaTDot = vR - vU;
    const fTyre = evaluateTyreForce(deltaT, deltaTDot, this.kTyre_N_m, this.cTyre_Ns_m);

    // 2. Kinematics & bushing normal load (zero-alloc, no pivot coords in RK4 stages)
    const deltaZw = zU - zS;
    const deltaZwVel = vU - vS;
    const kin = this.kinScratch;
    this.kinematics.solveFromWheelCompressionInto(deltaZw, deltaZwVel, kin);
    const shaftVelClamped =
      kin.shaftVel_mps > MAX_SHAFT_SPEED_MPS
        ? MAX_SHAFT_SPEED_MPS
        : kin.shaftVel_mps < -MAX_SHAFT_SPEED_MPS
          ? -MAX_SHAFT_SPEED_MPS
          : kin.shaftVel_mps;
    const normalLoad_N = this.kinematics.computeBushingNormalLoad(fTyre, kin.stroke_m);

    // 3. 1D shaft port evaluation & virtual-work projection to vertical wheel rate
    this.shaftPort.evaluateInto(kin.stroke_m, shaftVelClamped, normalLoad_N, this.forceScratch);
    const fWheelSusp = this.kinematics.projectShaftForceToWheel(
      this.forceScratch.total_N,
      kin.motionRatio,
    );

    const aS = fWheelSusp / this.sprungMass_kg - GRAVITY_MPS2 * (1 + gExt);
    const aU = (fTyre - fWheelSusp) / this.unsprungMass_kg - GRAVITY_MPS2;

    if (!Number.isFinite(aS) || !Number.isFinite(aU)) {
      throw new Error(`Non-finite acceleration in QuarterBikeSolver at t=${t_s.toFixed(6)}s`);
    }

    out[0] = vS;
    out[1] = aS;
    out[2] = vU;
    out[3] = aU;

    this.evalScratch[0] = kin.stroke_m;
    this.evalScratch[1] = kin.shaftVel_mps;
    this.evalScratch[2] = (aU - aS) / kin.motionRatio;
    this.evalScratch[3] = deltaT;
    this.evalScratch[4] = deltaTDot;
  }

  /** Add the sprung acceleration in `k1`, evaluated at the current state and time t_s. */
  private recordAcceleration(t_s: number): void {
    const accG = this.k1[1]! / GRAVITY_MPS2;
    const square = accG * accG;
    this.accPeakAbsG = Math.max(this.accPeakAbsG, Math.abs(accG));
    if (this.accHasSample) {
      this.accSquareIntegral += 0.5 * (this.accPrevSquare + square) * (t_s - this.accPrevTime_s);
    } else {
      this.accStartTime_s = t_s;
      this.accHasSample = true;
    }
    this.accPrevSquare = square;
    this.accPrevTime_s = t_s;
  }

  /** Peak and RMS chassis acceleration over every substep since the last setState (§2.8). */
  public getAccelerationStats(): ChassisAccelerationStats {
    this.evalDerivatives(this.state, this.currentTime_s, this.k1);
    this.recordAcceleration(this.currentTime_s);
    const elapsed_s = this.currentTime_s - this.accStartTime_s;
    return {
      peakAbsG: this.accPeakAbsG,
      rmsG: elapsed_s > 0 ? Math.sqrt(this.accSquareIntegral / elapsed_s) : this.accPeakAbsG,
    };
  }

  /**
   * Complete one RK4 step of size h_s ending at tEnd_s. Stage 1 must already be evaluated into `k1`
   * at (state, t_s). tEnd_s must equal the next step's start time so its terrain sample is reused.
   */
  private finishRk4Substep(t_s: number, h_s: number, tEnd_s: number): void {
    const y = this.state;
    const yt = this.yTmp;
    const k1 = this.k1;
    const k2 = this.k2;
    const k3 = this.k3;
    const k4 = this.k4;
    const halfH = 0.5 * h_s;

    for (let i = 0; i < 4; i++) yt[i] = y[i]! + halfH * k1[i]!;
    this.evalDerivatives(yt, t_s + halfH, k2);

    for (let i = 0; i < 4; i++) yt[i] = y[i]! + halfH * k2[i]!;
    this.evalDerivatives(yt, t_s + halfH, k3);

    for (let i = 0; i < 4; i++) yt[i] = y[i]! + h_s * k3[i]!;
    this.evalDerivatives(yt, tEnd_s, k4);

    const h6 = h_s / 6;
    for (let i = 0; i < 4; i++) {
      y[i] = y[i]! + h6 * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
    }
  }

  /**
   * Choose the next substep length in ticks of dt_s / WALL_SUBSTEPS from the stage-1 state, looking
   * ahead along the current shaft and tyre velocities so that a fast stroke is refined before it
   * reaches a stiff zone rather than after it is already inside.
   */
  private selectSubstepTicks(dt_s: number): number {
    const s = this.evalScratch[0]!;
    const v = this.evalScratch[1]!;
    const shaftAcc_mps2 = this.evalScratch[2]!;
    const tyreDefl_m = this.evalScratch[3]!;
    const sMax = this.maxStroke_m;

    // Solid backstops: would the next stiff-tier substep reach one?
    const stiffReach_m = (v * dt_s) / STIFF_SUBSTEPS;
    if (
      Math.max(s, s + stiffReach_m) > sMax ||
      Math.min(s, s + stiffReach_m) < TOP_OUT_BACKSTOP_START_M
    ) {
      return 1;
    }

    // Bumpers, HBO, tyre contact transition, shaft reversal: would the next base step reach one?
    const strokeEnd_m = s + v * dt_s;
    const tyreEnd_m = tyreDefl_m + this.evalScratch[4]! * dt_s;
    const velEnd_mps = v + shaftAcc_mps2 * dt_s;
    if (
      Math.max(s, strokeEnd_m) > STIFF_STROKE_HIGH_FRACTION * sMax ||
      Math.min(s, strokeEnd_m) < STIFF_STROKE_LOW_FRACTION * sMax ||
      (Math.max(tyreDefl_m, tyreEnd_m) > -STIFF_TYRE_BAND_M &&
        Math.min(tyreDefl_m, tyreEnd_m) < STIFF_TYRE_BAND_M) ||
      (Math.max(v, velEnd_mps) > -STIFF_SHAFT_VEL_BAND_MPS &&
        Math.min(v, velEnd_mps) < STIFF_SHAFT_VEL_BAND_MPS)
    ) {
      return WALL_SUBSTEPS / STIFF_SUBSTEPS;
    }
    return WALL_SUBSTEPS;
  }

  /** Advance state by dt_s using RK4 with predictive substepping, re-checked every substep (§2.8). */
  public stepRK4(t_s: number, dt_s: number): void {
    if (this.disableAdaptiveSubstepping) {
      this.evalDerivatives(this.state, t_s, this.k1);
      this.recordAcceleration(t_s);
      this.finishRk4Substep(t_s, dt_s, t_s + dt_s);
    } else {
      const tick_s = dt_s / WALL_SUBSTEPS;
      let done = 0;
      while (done < WALL_SUBSTEPS) {
        const t = t_s + done * tick_s;
        this.evalDerivatives(this.state, t, this.k1);
        this.recordAcceleration(t);
        const ticks = Math.min(this.selectSubstepTicks(dt_s), WALL_SUBSTEPS - done);
        done += ticks;
        this.finishRk4Substep(t, ticks * tick_s, t_s + done * tick_s);
      }
    }
    this.currentTime_s = t_s + dt_s;
  }

  /**
   * Telemetry never hides an instability. Tyre deflection is checked too, because the non-adhesive
   * tyre law returns 0 N for NaN input and would report a diverged wheel as airborne.
   */
  private assertFiniteSample(aS_mps2: number, tyreDefl_m: number, tyreDeflVel_mps: number): void {
    if (
      !Number.isFinite(aS_mps2) ||
      !Number.isFinite(tyreDefl_m) ||
      !Number.isFinite(tyreDeflVel_mps)
    ) {
      throw new Error(
        `Non-finite telemetry in QuarterBikeSolver at t=${this.currentTime_s.toFixed(6)}s`,
      );
    }
  }

  /** Populate a reusable TelemetrySampleCursor with the current state (zero allocation). */
  public writeTelemetrySample(out: TelemetrySampleCursor): void {
    const zS = this.state[0]!;
    const vS = this.state[1]!;
    const zU = this.state[2]!;
    const vU = this.state[3]!;

    this.sampleTerrainAt(this.currentTime_s);
    const zR = this.terrainScratch.elevation_m;
    const vR = this.terrainScratch.velocity_mps;
    const gExt = this.terrainScratch.externalG;

    const deltaT = zR - zU;
    const fTyre = evaluateTyreForce(deltaT, vR - vU, this.kTyre_N_m, this.cTyre_Ns_m);

    const deltaZw = zU - zS;
    const kin = this.kinScratch;
    this.kinematics.solveFromWheelCompressionInto(deltaZw, vU - vS, kin);
    const normalLoad_N = this.kinematics.computeBushingNormalLoad(fTyre, kin.stroke_m);
    this.shaftPort.evaluateInto(kin.stroke_m, kin.shaftVel_mps, normalLoad_N, this.forceScratch);

    const fWheelSusp = this.kinematics.projectShaftForceToWheel(
      this.forceScratch.total_N,
      kin.motionRatio,
    );
    const aS = fWheelSusp / this.sprungMass_kg - GRAVITY_MPS2 * (1 + gExt);
    this.assertFiniteSample(aS, deltaT, vR - vU);

    out.time_s = this.currentTime_s;
    out.stroke_m = kin.stroke_m;
    out.strokePct = (kin.stroke_m / this.maxStroke_m) * 100;
    out.shaftVel_mps = kin.shaftVel_mps;
    out.wheelTravel_m = deltaZw;
    out.terrainZ_m = zR;
    out.sprungZ_m = zS;
    out.unsprungZ_m = zU;
    out.sprungAccG = aS / GRAVITY_MPS2;
    out.springForce_N = this.forceScratch.spring_N + this.forceScratch.endStopElastic_N;
    out.dampingForce_N = this.forceScratch.damper_N;
    out.hboForce_N = this.forceScratch.hbo_N;
    out.tyreForce_N = fTyre;
    out.rockerAngle_rad = kin.rockerAngle_rad;
    out.bottomOutActive = kin.stroke_m >= 0.98 * this.maxStroke_m;
    out.airborne = fTyre <= 1e-3;
  }

  /** Write the current state directly into index `idx` of a pre-allocated TelemetrySlab. */
  public writeIntoSlab(slab: TelemetrySlab, idx: number): void {
    const zS = this.state[0]!;
    const vS = this.state[1]!;
    const zU = this.state[2]!;
    const vU = this.state[3]!;

    this.sampleTerrainAt(this.currentTime_s);
    const zR = this.terrainScratch.elevation_m;
    const vR = this.terrainScratch.velocity_mps;
    const gExt = this.terrainScratch.externalG;

    const deltaT = zR - zU;
    const fTyre = evaluateTyreForce(deltaT, vR - vU, this.kTyre_N_m, this.cTyre_Ns_m);

    const deltaZw = zU - zS;
    const kin = this.kinScratch;
    this.kinematics.solveFromWheelCompressionInto(deltaZw, vU - vS, kin);
    const normalLoad_N = this.kinematics.computeBushingNormalLoad(fTyre, kin.stroke_m);
    this.shaftPort.evaluateInto(kin.stroke_m, kin.shaftVel_mps, normalLoad_N, this.forceScratch);

    const fWheelSusp = this.kinematics.projectShaftForceToWheel(
      this.forceScratch.total_N,
      kin.motionRatio,
    );
    const aS = fWheelSusp / this.sprungMass_kg - GRAVITY_MPS2 * (1 + gExt);
    this.assertFiniteSample(aS, deltaT, vR - vU);

    slab.time_s[idx] = this.currentTime_s;
    slab.stroke_m[idx] = kin.stroke_m;
    slab.strokePct[idx] = (kin.stroke_m / this.maxStroke_m) * 100;
    slab.shaftVel_mps[idx] = kin.shaftVel_mps;
    slab.wheelTravel_m[idx] = deltaZw;
    slab.terrainZ_m[idx] = zR;
    slab.sprungZ_m[idx] = zS;
    slab.unsprungZ_m[idx] = zU;
    slab.sprungAccG[idx] = aS / GRAVITY_MPS2;
    slab.springForce_N[idx] = this.forceScratch.spring_N + this.forceScratch.endStopElastic_N;
    slab.dampingForce_N[idx] = this.forceScratch.damper_N;
    slab.hboForce_N[idx] = this.forceScratch.hbo_N;
    slab.tyreForce_N[idx] = fTyre;
    slab.rockerAngle_rad[idx] = kin.rockerAngle_rad;
  }

  /**
   * Compute total mechanical energy (kinetic + gravitational + spring/MCU + tyre) [J]
   * for Gate 1 post-landing energy decay checks.
   */
  public computeMechanicalEnergy_J(terrainZ_m = 0): number {
    const zS = this.state[0]!;
    const vS = this.state[1]!;
    const zU = this.state[2]!;
    const vU = this.state[3]!;

    const kin = this.kinScratch;
    this.kinematics.solveFromWheelCompressionInto(zU - zS, vU - vS, kin);
    const ke = 0.5 * this.sprungMass_kg * vS * vS + 0.5 * this.unsprungMass_kg * vU * vU;
    const peGrav =
      this.sprungMass_kg * GRAVITY_MPS2 * zS + this.unsprungMass_kg * GRAVITY_MPS2 * zU;
    const peSusp = this.shaftPort.evaluatePotentialEnergy(kin.stroke_m, 'dynamic');
    const peTyre = evaluateTyrePotentialEnergy(terrainZ_m - zU, this.kTyre_N_m);

    return ke + peGrav + peSusp + peTyre;
  }
}

export interface RunTrailSimulationOptions {
  /** Base integration step [s] (default 0.001 = 1000 Hz). */
  readonly baseDt_s?: number;
  /** Disable adaptive substepping (used for uniform high-rate convergence references). */
  readonly disableAdaptiveSubstepping?: boolean;
  /** Output TelemetrySlab sample rate [Hz] (default 500 Hz). */
  readonly sampleRate_Hz?: number;
}

export interface TrailSimulationResult {
  readonly staticSag: StaticSagResult;
  readonly kpis: RunKpiSummary;
  readonly curves: StaticCurveData;
  readonly slab: TelemetrySlab;
  readonly computeTime_ms: number;
}

/**
 * Run a complete deterministic Trail Run simulation and pack results into a transferable
 * SoA TelemetrySlab (downsampled to 500 Hz by default).
 */
export function runTrailSimulation(
  tuning: SuspensionTuningParams,
  trailConfig: TrailRunConfig,
  options: RunTrailSimulationOptions = {},
): TrailSimulationResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const meta = TRAIL_SCENARIOS[trailConfig.scenarioId];
  const model = SUSPENSION_MODELS[tuning.platformId];

  const baseDt_s = options.baseDt_s ?? BASE_PHYSICS_DT_S;
  const sampleRate_Hz = options.sampleRate_Hz ?? OUTPUT_SAMPLE_RATE_HZ;
  const duration_s = meta.duration_s;

  const stepsPerSample = Math.max(1, Math.round(1 / (sampleRate_Hz * baseDt_s)));
  const totalSamples = Math.floor(duration_s * sampleRate_Hz) + 1;

  const staticSag = solveStaticSag(tuning);
  const curves = computeStaticCurves(tuning);

  const solver = new QuarterBikeSolver(tuning, {
    terrainMode: 'trail',
    trailConfig,
    disableAdaptiveSubstepping: options.disableAdaptiveSubstepping ?? false,
  });

  // Start resting at static equilibrium directly on the starting terrain elevation (e.g. 1.35 m for bigDrop)
  const startTerrain = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  sampleTerrainInto(
    trailConfig.scenarioId,
    0,
    trailConfig.riderSpeed_mps,
    model.end,
    tuning.wheelSetup,
    startTerrain,
  );
  solver.initializeAtStaticEquilibrium(staticSag, startTerrain.elevation_m);

  const slab = allocateTelemetrySlab(totalSamples, sampleRate_Hz, duration_s);
  solver.writeIntoSlab(slab, 0);

  let simTime_s = 0;
  for (let sampleIdx = 1; sampleIdx < totalSamples; sampleIdx++) {
    for (let k = 0; k < stepsPerSample; k++) {
      solver.stepRK4(simTime_s, baseDt_s);
      simTime_s += baseDt_s;
    }
    solver.writeIntoSlab(slab, sampleIdx);
  }

  const hitWindows = getScenarioHitWindows(trailConfig.scenarioId, trailConfig.riderSpeed_mps);
  const kpis = computeRunKpis(
    slab,
    staticSag,
    model.maxStroke_m,
    hitWindows,
    solver.getAccelerationStats(),
  );
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    staticSag,
    kpis,
    curves,
    slab,
    computeTime_ms: t1 - t0,
  };
}
