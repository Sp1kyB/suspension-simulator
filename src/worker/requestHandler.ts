/**
 * Physics request handler shared by the Web Worker and the inline (no-Worker) fallback (M3-01)
 * Owns the live session: stepper, 60 Hz timer and paused state.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import {
  FullBikeLiveStepper,
  type LiveTraceBatch,
  LiveSimulationStepper,
  runFullBikeTrailSimulation,
  runTrailSimulation,
} from '../physics/solvers';
import type {
  ChassisSampleCursor,
  StaticCurveData,
  StaticSagResult,
  SuspensionEnd,
  TelemetrySampleCursor,
  TelemetrySlab,
  WorkerRequest,
  WorkerResponse,
} from '../types/contracts';

/**
 * Live session controls private to src/worker, on top of the frozen WorkerRequest contract.
 * While paused the session keeps its state and still answers PATCH_PARAMS, but time stands still.
 */
export type LiveControlRequest = { readonly type: 'PAUSE_LIVE' } | { readonly type: 'RESUME_LIVE' };

export type PhysicsRequest = WorkerRequest | LiveControlRequest;

/**
 * What a LIVE_TICK looks like on the wire, private to src/worker. It carries only what changed;
 * PhysicsWorkerClient rebuilds the full contract LIVE_TICK for its listeners.
 */
export interface LiveDeltaResponse {
  readonly type: 'LIVE_DELTA';
  readonly staticSag: StaticSagResult;
  /** Present only on the first tick of a session and after a parameter patch. */
  readonly curves: StaticCurveData | undefined;
  readonly timestamp_s: number;
  readonly latest: Readonly<TelemetrySampleCursor>;
  readonly trace: LiveTraceBatch;
}

/** One end of a full-bike live tick, as changes since the previous one. */
export interface LiveEndDelta {
  readonly staticSag: StaticSagResult;
  readonly curves: StaticCurveData | undefined;
  readonly latest: Readonly<TelemetrySampleCursor>;
  readonly trace: LiveTraceBatch;
}

/** BIKE_LIVE_TICK on the wire, private to src/worker like LiveDeltaResponse. */
export interface BikeLiveDeltaResponse {
  readonly type: 'BIKE_LIVE_DELTA';
  readonly timestamp_s: number;
  readonly ends: Readonly<Record<SuspensionEnd, LiveEndDelta>>;
  readonly chassis: ChassisSampleCursor;
}

export type PhysicsResponse =
  | Exclude<WorkerResponse, { type: 'LIVE_TICK' } | { type: 'BIKE_LIVE_TICK' }>
  | LiveDeltaResponse
  | BikeLiveDeltaResponse;

export type EmitResponse = (response: PhysicsResponse, transfer: Transferable[]) => void;

/** Target ~60 Hz live streaming packet emission rate. */
const LIVE_TICK_INTERVAL_MS = 16;

function collectUniqueBuffers(slab: TelemetrySlab, curves: StaticCurveData): Transferable[] {
  const buffers = new Set<Transferable>([slab.buffer]);
  for (const channel of [
    curves.stroke_mm,
    curves.staticSpringForce_N,
    curves.dynamicSpringForce_N,
    curves.velocity_mps,
    curves.damperForce_N,
    curves.hboForceAt90Pct_N,
  ]) {
    if (channel.buffer instanceof ArrayBuffer) {
      buffers.add(channel.buffer);
    }
  }
  return [...buffers];
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export class PhysicsRequestHandler {
  private stepper: LiveSimulationStepper | FullBikeLiveStepper | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = 0;
  private sentCurves: StaticCurveData | null = null;
  private sentBikeCurves: Partial<Record<SuspensionEnd, StaticCurveData>> = {};

  constructor(private readonly emit: EmitResponse) {}

  /** Process one request. Failures are reported as ERROR responses, never thrown. */
  public handle(msg: PhysicsRequest): void {
    if (msg.type === 'PRECOMPUTE_RUN') {
      try {
        const result = runTrailSimulation(msg.tuning, msg.trail);
        this.emit(
          { type: 'RUN_COMPLETE', requestId: msg.requestId, ...result },
          collectUniqueBuffers(result.slab, result.curves),
        );
      } catch (err) {
        this.emit({ type: 'ERROR', requestId: msg.requestId, message: errorMessage(err) }, []);
      }
      return;
    }
    if (msg.type === 'PRECOMPUTE_BIKE_RUN') {
      try {
        const result = runFullBikeTrailSimulation(msg.setup, msg.trail);
        const buffers = new Set<Transferable>([result.chassis.buffer]);
        for (const end of [result.ends.front, result.ends.rear]) {
          for (const buffer of collectUniqueBuffers(end.slab, end.curves)) {
            buffers.add(buffer);
          }
        }
        this.emit({ type: 'BIKE_RUN_COMPLETE', requestId: msg.requestId, ...result }, [...buffers]);
      } catch (err) {
        this.emit({ type: 'ERROR', requestId: msg.requestId, message: errorMessage(err) }, []);
      }
      return;
    }
    this.guardLive(
      () => this.handleLive(msg),
      msg.type === 'START_LIVE' || msg.type === 'START_LIVE_BIKE' ? msg.requestId : undefined,
    );
  }

  /** End the live session and its timer. */
  public stopLive(): void {
    this.stopTimer();
    this.stepper = null;
    this.sentCurves = null;
    this.sentBikeCurves = {};
  }

  private handleLive(
    msg: Exclude<PhysicsRequest, { type: 'PRECOMPUTE_RUN' | 'PRECOMPUTE_BIKE_RUN' }>,
  ): void {
    if (msg.type === 'START_LIVE') {
      this.stopLive();
      this.stepper = new LiveSimulationStepper(msg.mode, msg.tuning, msg.drop, msg.dyno);
      // Emit the initial frame immediately so the UI updates without waiting 16 ms
      this.emitLiveTick(this.stepper);
      this.startTimer();
      return;
    }
    if (msg.type === 'START_LIVE_BIKE') {
      this.stopLive();
      if (msg.mode !== 'liveDrop') {
        throw new Error('The full bike has no Live Dyno: the dyno drives a single end');
      }
      this.stepper = new FullBikeLiveStepper(msg.setup, msg.drop);
      this.emitLiveTick(this.stepper);
      this.startTimer();
      return;
    }
    const stepper = this.stepper;
    if (!stepper) {
      return;
    }
    switch (msg.type) {
      case 'STOP_LIVE':
        this.stopLive();
        break;
      case 'PAUSE_LIVE':
        this.stopTimer();
        break;
      case 'RESUME_LIVE':
        this.startTimer();
        break;
      case 'PATCH_PARAMS':
        if (stepper instanceof LiveSimulationStepper) {
          stepper.patchParams(msg.tuning, msg.dyno);
          this.emitLiveTick(stepper);
        }
        break;
      case 'PATCH_BIKE_PARAMS':
        if (stepper instanceof FullBikeLiveStepper) {
          stepper.patchSetup(msg.setup);
          this.emitLiveTick(stepper);
        }
        break;
      case 'TRIGGER_DROP':
        stepper.triggerDrop(msg.dropHeight_m);
        this.lastTickMs = performance.now();
        this.emitLiveTick(stepper);
        break;
    }
  }

  /** Any live failure ends the session: its state can no longer be trusted. */
  private guardLive(action: () => void, requestId?: number): void {
    try {
      action();
    } catch (err) {
      this.stopLive();
      this.emit({ type: 'ERROR', requestId, message: errorMessage(err) }, []);
    }
  }

  private startTimer(): void {
    if (this.timerId !== null) {
      return;
    }
    this.lastTickMs = performance.now();
    this.timerId = setInterval(() => this.guardLive(() => this.tick()), LIVE_TICK_INTERVAL_MS);
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private tick(): void {
    if (!this.stepper) {
      return;
    }
    const now = performance.now();
    const dtWall_s = Math.max(0, (now - this.lastTickMs) / 1000);
    this.lastTickMs = now;
    this.stepper.advance(dtWall_s);
    this.emitLiveTick(this.stepper);
  }

  private emitBikeLiveTick(stepper: FullBikeLiveStepper): void {
    const transfer: Transferable[] = [];
    const endDelta = (end: SuspensionEnd): LiveEndDelta => {
      const curves = stepper.getCurves(end);
      const curvesChanged = curves !== this.sentBikeCurves[end];
      this.sentBikeCurves[end] = curves;
      const trace = stepper.takeTraceBatch(end);
      transfer.push(trace.samples.buffer);
      return {
        staticSag: stepper.getStaticSag(end),
        curves: curvesChanged ? curves : undefined,
        latest: { ...stepper.getLatestSample(end) },
        trace,
      };
    };
    this.emit(
      {
        type: 'BIKE_LIVE_DELTA',
        timestamp_s: stepper.getSimTime_s(),
        ends: { front: endDelta('front'), rear: endDelta('rear') },
        chassis: { ...stepper.getChassisSample() },
      },
      transfer,
    );
  }

  private emitLiveTick(stepper: LiveSimulationStepper | FullBikeLiveStepper): void {
    if (stepper instanceof FullBikeLiveStepper) {
      this.emitBikeLiveTick(stepper);
      return;
    }
    const curves = stepper.getCurves();
    const curvesChanged = curves !== this.sentCurves;
    this.sentCurves = curves;
    const trace = stepper.takeTraceBatch();
    this.emit(
      {
        type: 'LIVE_DELTA',
        staticSag: stepper.getStaticSag(),
        curves: curvesChanged ? curves : undefined,
        timestamp_s: stepper.getSimTime_s(),
        latest: { ...stepper.getLatestSample() },
        trace,
      },
      // The curves are cloned, not transferred: the stepper keeps using them
      [trace.samples.buffer],
    );
  }
}
