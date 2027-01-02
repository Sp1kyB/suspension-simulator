/**
 * 1 to 16 kHz Predictive Substepped RK4 & 2-DOF Quarter-Bike Dynamics Solver (M2-06)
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
import {
  type ChassisAccelerationStats,
  RunExtremesTracker,
  computeRunKpis,
} from '../kpi/computeKpis';
import { getScenarioHitWindows, sampleTerrainInto } from '../tracks/scenarios';
import { computeStaticCurves, solveStaticSag } from './staticSagSolver';
import {
  EIGENVALUE_STEP_LIMIT,
  MAX_SUBSTEPS,
  boundWheelDamping_Ns_m,
  createEndMotion,
  selectZoneTicks,
} from './substepControl';

export const BASE_PHYSICS_DT_S = 0.001; // 1000 Hz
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
  public wheelRadius_m: number;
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
  private readonly extremes = new RunExtremesTracker();
  // Shaft/tyre motion of the latest derivative evaluation (stage 1 feeds substep selection)
  private readonly evalMotion = createEndMotion();
  private evalTyreForce_N = 0;
  // Accelerations from the latest solveAccelerations call
  private sprungAcc_mps2 = 0;
  private unsprungAcc_mps2 = 0;
  /** 1 / m_s + 1 / m_u [1/kg] */
  private relativeCompliance = 0;
  /** Extra inertia of wheel motion relative to the frame [kg] (F-07) */
  private relativeInertia_kg = 0;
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
    this.wheelRadius_m =
      model.end === 'front' ? chassis.frontWheelRadius_m : chassis.rearWheelRadius_m;

    this.kinematics = createKinematicsAdapterForPlatform(
      tuning.platformId,
      tuning.rigMode,
      tuning.wheelSetup,
    );
    this.shaftPort = createSuspensionShaftPort(tuning, 'dynamic');
    this.updateRelativeInertia();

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
    this.extremes.reset();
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
    this.wheelRadius_m =
      model.end === 'front' ? chassis.frontWheelRadius_m : chassis.rearWheelRadius_m;
    this.kinematics = createKinematicsAdapterForPlatform(
      tuning.platformId,
      tuning.rigMode,
      tuning.wheelSetup,
    );
    this.shaftPort.patchTuning(tuning);
    this.updateRelativeInertia();
  }

  private updateRelativeInertia(): void {
    this.relativeCompliance = 1 / this.sprungMass_kg + 1 / this.unsprungMass_kg;
    this.relativeInertia_kg = this.kinematics.relativeInertiaFactor * this.unsprungMass_kg;
  }

  /**
   * Sprung and unsprung accelerations under the given forces. The wheel's fore-aft motion along a raked
   * fork adds an inertia that resists relative acceleration only, so the whole bike still falls at g.
   */
  private solveAccelerations(fTyre_N: number, fWheelSusp_N: number, gExt: number): void {
    let aS = fWheelSusp_N / this.sprungMass_kg - GRAVITY_MPS2 * (1 + gExt);
    let aU = (fTyre_N - fWheelSusp_N) / this.unsprungMass_kg - GRAVITY_MPS2;
    const inertia_kg = this.relativeInertia_kg;
    if (inertia_kg > 0) {
      const inertial_N = (inertia_kg * (aU - aS)) / (1 + inertia_kg * this.relativeCompliance);
      aS += inertial_N / this.sprungMass_kg;
      aU -= inertial_N / this.unsprungMass_kg;
    }
    this.sprungAcc_mps2 = aS;
    this.unsprungAcc_mps2 = aU;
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

    this.solveAccelerations(fTyre, fWheelSusp, gExt);
    const aS = this.sprungAcc_mps2;
    const aU = this.unsprungAcc_mps2;

    if (!Number.isFinite(aS) || !Number.isFinite(aU)) {
      throw new Error(`Non-finite acceleration in QuarterBikeSolver at t=${t_s.toFixed(6)}s`);
    }

    out[0] = vS;
    out[1] = aS;
    out[2] = vU;
    out[3] = aU;

    const motion = this.evalMotion;
    motion.stroke_m = kin.stroke_m;
    motion.shaftVel_mps = kin.shaftVel_mps;
    motion.shaftAcc_mps2 = (aU - aS) / kin.motionRatio;
    motion.tyreDefl_m = deltaT;
    motion.tyreDeflVel_mps = deltaTDot;
    motion.tyreDeflAcc_mps2 = -aU;
    motion.normalLoad_N = normalLoad_N;
    motion.motionRatio = kin.motionRatio;
    this.evalTyreForce_N = fTyre;
  }

  /** Add the stage-1 evaluation in `k1`, at the current state and time t_s, to the run statistics. */
  private recordStage1(t_s: number): void {
    this.extremes.record(t_s, this.evalMotion.stroke_m, this.evalTyreForce_N, this.maxStroke_m);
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

  /** Peak and RMS chassis acceleration, and stroke and tyre-force extremes, over every substep since the last setState (§2.8). */
  public getAccelerationStats(): ChassisAccelerationStats {
    this.evalDerivatives(this.state, this.currentTime_s, this.k1);
    this.recordStage1(this.currentTime_s);
    const elapsed_s = this.currentTime_s - this.accStartTime_s;
    return {
      peakAbsG: this.accPeakAbsG,
      rmsG: elapsed_s > 0 ? Math.sqrt(this.accSquareIntegral / elapsed_s) : this.accPeakAbsG,
      extremes: this.extremes.snapshot(),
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

  /** Next substep in ticks of dt_s / MAX_SUBSTEPS, from the stage-1 state (see substepControl). */
  private selectSubstepTicks(dt_s: number): number {
    const motion = this.evalMotion;
    const tick_s = dt_s / MAX_SUBSTEPS;
    // Inverse mass seen by a force between wheel and frame
    const compliance = this.relativeCompliance / (1 + this.relativeInertia_kg * this.relativeCompliance);
    let ticks = selectZoneTicks(motion, this.maxStroke_m, dt_s);
    while (ticks > 1) {
      const h_s = ticks * tick_s;
      const lambda = boundWheelDamping_Ns_m(this.shaftPort, motion, h_s) * compliance;
      if (h_s * lambda <= EIGENVALUE_STEP_LIMIT) break;
      ticks >>= 1;
    }
    return ticks;
  }

  /** Advance state by dt_s using RK4 with predictive substepping, re-checked every substep (§2.8). */
  public stepRK4(t_s: number, dt_s: number): void {
    if (this.disableAdaptiveSubstepping) {
      this.evalDerivatives(this.state, t_s, this.k1);
      this.recordStage1(t_s);
      this.finishRk4Substep(t_s, dt_s, t_s + dt_s);
    } else {
      const tick_s = dt_s / MAX_SUBSTEPS;
      let done = 0;
      while (done < MAX_SUBSTEPS) {
        const t = t_s + done * tick_s;
        this.evalDerivatives(this.state, t, this.k1);
        this.recordStage1(t);
        const ticks = Math.min(this.selectSubstepTicks(dt_s), MAX_SUBSTEPS - done);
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
    this.solveAccelerations(fTyre, fWheelSusp, gExt);
    const aS = this.sprungAcc_mps2;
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
    out.wheelOmega_radps =
      this.terrainMode === 'trail' && this.trailConfig
        ? this.trailConfig.riderSpeed_mps / this.wheelRadius_m
        : 0;
    out.tyreSlipRatio = 0;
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
    this.solveAccelerations(fTyre, fWheelSusp, gExt);
    const aS = this.sprungAcc_mps2;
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
    slab.wheelOmega_radps[idx] =
      this.terrainMode === 'trail' && this.trailConfig
        ? this.trailConfig.riderSpeed_mps / this.wheelRadius_m
        : 0;
    slab.tyreSlipRatio[idx] = 0;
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
    const vRel = vU - vS;
    const ke =
      0.5 * this.sprungMass_kg * vS * vS +
      0.5 * this.unsprungMass_kg * vU * vU +
      0.5 * this.relativeInertia_kg * vRel * vRel;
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
