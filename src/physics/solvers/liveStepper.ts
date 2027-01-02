/**
 * Real-Time Live Dyno Shaker & Drop Test Accumulator Stepper (dt_wall <= 50 ms) (M2-06)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §1.2, §2.2
 */

import type {
  BikeSetupTuning,
  ChassisSampleCursor,
  LiveDropConfig,
  LiveDynoConfig,
  LiveTelemetryPacket,
  StaticCurveData,
  StaticSagResult,
  SuspensionEnd,
  SuspensionTuningParams,
  TelemetrySampleCursor,
} from '../../types/contracts';
import {
  type ExtendedSuspensionShaftPort,
  createMutableShaftForceBreakdown,
  createSuspensionShaftPort,
} from '../components';
import { SUSPENSION_MODELS } from '../constants/oemSpecs';
import { createKinematicsAdapterForPlatform } from '../kinematics';
import { FullBikeSolver } from './fullBikeSolver';
import { type LiveTraceBatch, LiveTraceWindow } from './liveTraceWindow';
import { BASE_PHYSICS_DT_S, OUTPUT_SAMPLE_RATE_HZ, QuarterBikeSolver } from './quarterBikeSolver';
import { computeStaticCurves, solveStaticSag, solveUnloadedTopOutStroke } from './staticSagSolver';

/** Maximum wall-clock step [s] to survive browser tab-switching without spiral-of-death spikes. */
export const MAX_LIVE_DT_WALL_S = 0.05; // 50 ms
export const LIVE_TRACE_WINDOW_S = 5.0;
const LIVE_TRACE_SAMPLES = Math.round(LIVE_TRACE_WINDOW_S * OUTPUT_SAMPLE_RATE_HZ); // 2500

/** Empty trace window, for the stepper and for whoever reassembles its batches. */
export function createLiveTraceWindow(): LiveTraceWindow {
  return new LiveTraceWindow(LIVE_TRACE_SAMPLES, OUTPUT_SAMPLE_RATE_HZ);
}

export type LiveMode = 'liveDrop' | 'liveDyno';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function createSampleCursor(): TelemetrySampleCursor {
  return {
    time_s: 0,
    stroke_m: 0,
    strokePct: 0,
    shaftVel_mps: 0,
    wheelTravel_m: 0,
    terrainZ_m: 0,
    sprungZ_m: 0,
    unsprungZ_m: 0,
    sprungAccG: 0,
    springForce_N: 0,
    dampingForce_N: 0,
    hboForce_N: 0,
    tyreForce_N: 0,
    rockerAngle_rad: 0,
    wheelOmega_radps: 0,
    tyreSlipRatio: 0,
    bottomOutActive: false,
    airborne: false,
  };
}

/** Accumulator steps per trace sample (1000 Hz physics, 500 Hz trace). */
const STEPS_PER_SAMPLE = Math.round(1 / (OUTPUT_SAMPLE_RATE_HZ * BASE_PHYSICS_DT_S));

/**
 * Fixed-timestep (1000 Hz) live accumulator stepper supporting:
 *  - Live Drop Test (In-Frame or 1:1, airborne release from 0.5–2.0 m)
 *  - Live Dyno Shaker (direct 1:1 kinematic sinusoidal actuator)
 */
export class LiveSimulationStepper {
  private mode: LiveMode;
  private tuning: SuspensionTuningParams;
  private dynoConfig: LiveDynoConfig;
  private dropConfig: LiveDropConfig;

  private readonly solver: QuarterBikeSolver;
  private readonly dynoShaftPort: ExtendedSuspensionShaftPort;
  private readonly forceScratch = createMutableShaftForceBreakdown();

  private staticSag: StaticSagResult;
  private curves: StaticCurveData;

  private simTime_s = 0;
  /** Shaker phase [rad] in [0, 2*pi), accumulated so a frequency change never jumps the stroke. */
  private dynoPhase_rad = 0;
  private accumulator_s = 0;
  private sampleStepCounter = 0;

  private readonly trace = createLiveTraceWindow();

  private readonly latest: TelemetrySampleCursor = createSampleCursor();

  constructor(
    mode: LiveMode,
    tuning: SuspensionTuningParams,
    dropConfig: LiveDropConfig = { dropHeight_m: 1.2 },
    dynoConfig: LiveDynoConfig = {
      frequency_Hz: 3.5,
      amplitude_m: 0.015,
      midStrokeBiasFraction: 0.4,
    },
  ) {
    this.mode = mode;
    this.tuning = tuning;
    this.dropConfig = dropConfig;
    this.dynoConfig = dynoConfig;

    this.solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
    this.dynoShaftPort = createSuspensionShaftPort(tuning, 'dynamic');

    this.staticSag = solveStaticSag(tuning);
    this.curves = computeStaticCurves(tuning);

    if (mode === 'liveDrop') {
      this.triggerDrop(dropConfig.dropHeight_m);
    } else {
      this.evaluateDyno();
      this.trace.push(this.latest);
    }
  }

  public getDropHeight_m(): number {
    return this.dropConfig.dropHeight_m;
  }

  public getMode(): LiveMode {
    return this.mode;
  }

  public getSimTime_s(): number {
    return this.simTime_s;
  }

  public getStaticSag(): StaticSagResult {
    return this.staticSag;
  }

  public getCurves(): StaticCurveData {
    return this.curves;
  }

  public getLatestSample(): Readonly<TelemetrySampleCursor> {
    return this.latest;
  }

  /**
   * Mutate active solver coefficients in-place on the next 1 ms tick WITHOUT resetting state y.
   */
  public patchParams(tuning: SuspensionTuningParams, dyno?: LiveDynoConfig): void {
    this.tuning = tuning;
    if (dyno) {
      this.dynoConfig = dyno;
    }
    this.solver.patchTuning(tuning);
    this.dynoShaftPort.patchTuning(tuning);
    this.staticSag = solveStaticSag(tuning);
    this.curves = computeStaticCurves(tuning);
    if (this.mode === 'liveDyno') {
      // Show the new setup at the current instant, also while the session is paused
      this.evaluateDyno();
    }
  }

  /** Atomic Live Drop Test reset from unloaded top-out equilibrium at height h_drop [0.5..2.0 m]. */
  public triggerDrop(dropHeight_m: number): void {
    const clampedHeight_m = clamp(dropHeight_m, 0.5, 2.0);
    this.dropConfig = { dropHeight_m: clampedHeight_m };
    this.mode = 'liveDrop';

    const topOutStroke_m = solveUnloadedTopOutStroke(this.tuning);
    const kin = createKinematicsAdapterForPlatform(
      this.tuning.platformId,
      this.tuning.rigMode,
      this.tuning.wheelSetup,
    );
    const deltaZwTopOut_m = kin.solveWheelTravelFromStroke(topOutStroke_m);

    this.simTime_s = 0;
    this.accumulator_s = 0;
    this.sampleStepCounter = 0;
    this.dynoPhase_rad = 0;
    this.trace.reset();

    // z_u = h_drop, z_s = h_drop - deltaZw_topout, v_s = v_u = 0
    this.solver.setState(clampedHeight_m - deltaZwTopOut_m, 0, clampedHeight_m, 0, 0);
    this.solver.writeTelemetrySample(this.latest);
    this.trace.push(this.latest);
  }

  /**
   * Advance live simulation by wall-clock delta `dtWall_s` (strictly clamped to <= 50 ms).
   * Returns number of 1000 Hz physics ticks executed.
   */
  public advance(dtWall_s: number): number {
    const safeDt = Number.isFinite(dtWall_s) && dtWall_s > 0
      ? Math.min(dtWall_s, MAX_LIVE_DT_WALL_S)
      : 0;
    this.accumulator_s += safeDt;

    let ticks = 0;

    while (this.accumulator_s + 1e-12 >= BASE_PHYSICS_DT_S) {
      if (this.mode === 'liveDrop') {
        this.solver.stepRK4(this.simTime_s, BASE_PHYSICS_DT_S);
        this.simTime_s += BASE_PHYSICS_DT_S;
        this.solver.writeTelemetrySample(this.latest);
      } else {
        this.simTime_s += BASE_PHYSICS_DT_S;
        this.dynoPhase_rad =
          (this.dynoPhase_rad + this.dynoOmega_radps() * BASE_PHYSICS_DT_S) % (2 * Math.PI);
        this.evaluateDyno();
      }

      this.accumulator_s = Math.max(0, this.accumulator_s - BASE_PHYSICS_DT_S);
      this.sampleStepCounter += 1;
      ticks += 1;

      if (this.sampleStepCounter >= STEPS_PER_SAMPLE) {
        this.sampleStepCounter = 0;
        this.trace.push(this.latest);
      }
    }

    return ticks;
  }

  private dynoOmega_radps(): number {
    return 2 * Math.PI * clamp(this.dynoConfig.frequency_Hz, 0.5, 15.0);
  }

  /** Evaluate the shaker at the current accumulated phase. */
  private evaluateDyno(): void {
    const model = SUSPENSION_MODELS[this.tuning.platformId];
    const maxStroke = model.maxStroke_m;
    const s0 = this.dynoConfig.midStrokeBiasFraction * maxStroke;
    const omega = this.dynoOmega_radps();
    const amp = clamp(
      this.dynoConfig.amplitude_m,
      model.dynoAmplitudeRange_m[0],
      model.dynoAmplitudeRange_m[1],
    );

    const rawStroke = s0 + amp * Math.sin(this.dynoPhase_rad);
    const stroke_m = clamp(rawStroke, 0.001 * maxStroke, 0.995 * maxStroke);
    // A shaker held at the end of its range is not moving (#167)
    const shaftVel_mps =
      stroke_m === rawStroke ? omega * amp * Math.cos(this.dynoPhase_rad) : 0;

    this.dynoShaftPort.evaluateInto(stroke_m, shaftVel_mps, 0, this.forceScratch);

    const out = this.latest;
    out.time_s = this.simTime_s;
    out.stroke_m = stroke_m;
    out.strokePct = (stroke_m / maxStroke) * 100;
    out.shaftVel_mps = shaftVel_mps;
    out.wheelTravel_m = stroke_m; // Direct 1:1 bench actuator
    out.terrainZ_m = 0;
    out.sprungZ_m = 0; // Sprung mount clamped fixed
    out.unsprungZ_m = stroke_m;
    out.sprungAccG = 0;
    out.springForce_N = this.forceScratch.spring_N + this.forceScratch.endStopElastic_N;
    out.dampingForce_N = this.forceScratch.damper_N;
    out.hboForce_N = this.forceScratch.hbo_N;
    out.tyreForce_N = 0;
    out.rockerAngle_rad = 0;
    out.bottomOutActive = stroke_m >= 0.98 * maxStroke;
    out.airborne = false;
  }

  /** Trace samples added since the previous call, for streaming. */
  public takeTraceBatch(): LiveTraceBatch {
    return this.trace.takeBatch();
  }

  /** Full-window packet. Its trace is a view, valid only until the next advance or drop. */
  public getPacket(): LiveTelemetryPacket {
    return {
      timestamp_s: this.simTime_s,
      latest: this.latest,
      traceSampleCount: this.trace.count,
      traceSlab: this.trace.viewSlab(),
    };
  }
}

interface EndChannel {
  staticSag: StaticSagResult;
  curves: StaticCurveData;
  readonly latest: TelemetrySampleCursor;
  readonly trace: LiveTraceWindow;
}

/**
 * Live Drop Test on the full bike with rider: both wheels are released together, and both ends and
 * the chassis are streamed. The Live Dyno stays on LiveSimulationStepper (single end).
 */
export class FullBikeLiveStepper {
  private setup: BikeSetupTuning;
  private dropHeight_m = 0;
  private readonly solver: FullBikeSolver;
  private readonly channels: Record<SuspensionEnd, EndChannel>;
  private readonly chassis: ChassisSampleCursor = {
    time_s: 0,
    frameHeave_m: 0,
    framePitch_rad: 0,
    riderHeave_m: 0,
    riderPitch_rad: 0,
    frameAccG: 0,
    riderAccG: 0,
  };

  private simTime_s = 0;
  private accumulator_s = 0;
  private sampleStepCounter = 0;

  constructor(setup: BikeSetupTuning, dropConfig: LiveDropConfig = { dropHeight_m: 1.2 }) {
    this.setup = setup;
    this.solver = new FullBikeSolver(setup, { terrainMode: 'flatZero' });
    const channel = (tuning: SuspensionTuningParams): EndChannel => ({
      staticSag: solveStaticSag(tuning),
      curves: computeStaticCurves(tuning),
      latest: createSampleCursor(),
      trace: createLiveTraceWindow(),
    });
    this.channels = { front: channel(setup.front), rear: channel(setup.rear) };
    this.triggerDrop(dropConfig.dropHeight_m);
  }

  public getDropHeight_m(): number {
    return this.dropHeight_m;
  }

  public getSimTime_s(): number {
    return this.simTime_s;
  }

  public getStaticSag(end: SuspensionEnd): StaticSagResult {
    return this.channels[end].staticSag;
  }

  public getCurves(end: SuspensionEnd): StaticCurveData {
    return this.channels[end].curves;
  }

  public getLatestSample(end: SuspensionEnd): Readonly<TelemetrySampleCursor> {
    return this.channels[end].latest;
  }

  public getChassisSample(): Readonly<ChassisSampleCursor> {
    return this.chassis;
  }

  /** New dials, shock or rider mass without resetting the motion. */
  public patchSetup(setup: BikeSetupTuning): void {
    const previous = this.setup;
    this.setup = setup;
    this.solver.patchSetup(setup);
    for (const end of ['front', 'rear'] as const) {
      if (previous[end] !== setup[end]) {
        this.channels[end].staticSag = solveStaticSag(setup[end]);
        this.channels[end].curves = computeStaticCurves(setup[end]);
      }
    }
  }

  /** Release the whole bike again from `dropHeight_m` [0.5..2.0 m]. */
  public triggerDrop(dropHeight_m: number): void {
    this.dropHeight_m = clamp(dropHeight_m, 0.5, 2.0);
    this.simTime_s = 0;
    this.accumulator_s = 0;
    this.sampleStepCounter = 0;
    this.solver.initializeForDrop(this.dropHeight_m, 0);
    this.writeLatest();
    for (const end of ['front', 'rear'] as const) {
      this.channels[end].trace.reset();
      this.channels[end].trace.push(this.channels[end].latest);
    }
  }

  /** Advance by wall-clock time, clamped to 50 ms. Returns the number of 1000 Hz ticks run. */
  public advance(dtWall_s: number): number {
    const safeDt = Number.isFinite(dtWall_s) && dtWall_s > 0
      ? Math.min(dtWall_s, MAX_LIVE_DT_WALL_S)
      : 0;
    this.accumulator_s += safeDt;

    let ticks = 0;
    while (this.accumulator_s + 1e-12 >= BASE_PHYSICS_DT_S) {
      this.solver.stepRK4(this.simTime_s, BASE_PHYSICS_DT_S);
      this.simTime_s += BASE_PHYSICS_DT_S;
      this.writeLatest();
      this.accumulator_s = Math.max(0, this.accumulator_s - BASE_PHYSICS_DT_S);
      this.sampleStepCounter += 1;
      ticks += 1;

      if (this.sampleStepCounter >= STEPS_PER_SAMPLE) {
        this.sampleStepCounter = 0;
        this.channels.front.trace.push(this.channels.front.latest);
        this.channels.rear.trace.push(this.channels.rear.latest);
      }
    }
    return ticks;
  }

  private writeLatest(): void {
    this.solver.writeEndTelemetrySample('front', this.channels.front.latest);
    this.solver.writeEndTelemetrySample('rear', this.channels.rear.latest);
    this.solver.writeChassisSample(this.chassis);
  }

  public takeTraceBatch(end: SuspensionEnd): LiveTraceBatch {
    return this.channels[end].trace.takeBatch();
  }

  /** Full-window packet. Its trace is a view, valid only until the next advance or drop. */
  public getPacket(end: SuspensionEnd): LiveTelemetryPacket {
    const channel = this.channels[end];
    return {
      timestamp_s: this.simTime_s,
      latest: channel.latest,
      traceSampleCount: channel.trace.count,
      traceSlab: channel.trace.viewSlab(),
    };
  }
}
