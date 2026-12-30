/**
 * Main-Thread Typed Physics Web Worker RPC Bridge & Frame Coalescer (M3-01)
 * - Trail Run solves are single-flight with one latest-wins pending slot, so a long slider drag
 *   shows every finished solve instead of discarding all of them.
 * - Live patches are coalesced to at most 1 per animation frame.
 * - A live session lost to an error, or a crashed worker, is rebuilt by the next user action.
 *
 * Includes a safe inline fallback when `Worker` is unavailable (e.g. Node/Vitest).
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import { createLiveTraceWindow } from '../physics/solvers';
import type {
  BikeSetupTuning,
  LiveDropConfig,
  LiveDynoConfig,
  StaticCurveData,
  SuspensionEnd,
  SuspensionTuningParams,
  TrailRunConfig,
  WorkerResponse,
} from '../types/contracts';
import {
  type BikeLiveDeltaResponse,
  type LiveDeltaResponse,
  type PhysicsRequest,
  PhysicsRequestHandler,
  type PhysicsResponse,
} from './requestHandler';

export type RunCompleteResponse = Extract<WorkerResponse, { type: 'RUN_COMPLETE' }>;
export type LiveTickResponse = Extract<WorkerResponse, { type: 'LIVE_TICK' }>;
export type WorkerErrorResponse = Extract<WorkerResponse, { type: 'ERROR' }>;
export type BikeRunCompleteResponse = Extract<WorkerResponse, { type: 'BIKE_RUN_COMPLETE' }>;
export type BikeLiveTickResponse = Extract<WorkerResponse, { type: 'BIKE_LIVE_TICK' }>;

/** Inputs of one Trail Run solve. */
export interface PrecomputeJob {
  readonly tuning: SuspensionTuningParams;
  readonly trail: TrailRunConfig;
}

/** Inputs of one full-bike Trail Run solve. */
export interface BikePrecomputeJob {
  readonly setup: BikeSetupTuning;
  readonly trail: TrailRunConfig;
}

type AnyPrecomputeJob = PrecomputeJob | BikePrecomputeJob;

export type BikeRunCompleteListener = (
  msg: BikeRunCompleteResponse,
  job: BikePrecomputeJob,
) => void;
export type BikeLiveTickListener = (msg: BikeLiveTickResponse) => void;

/** `job` holds the inputs that produced `msg`; during a drag they lag behind the current dials. */
export type RunCompleteListener = (msg: RunCompleteResponse, job: PrecomputeJob) => void;
/** The packet's trace is a view into a reused buffer: copy whatever must outlive the next tick. */
export type LiveTickListener = (msg: LiveTickResponse) => void;
export type WorkerErrorListener = (msg: WorkerErrorResponse) => void;

type PendingPatch =
  | { readonly tuning: SuspensionTuningParams; readonly dyno?: LiveDynoConfig }
  | { readonly setup: BikeSetupTuning };

/** Everything needed to rebuild the live session after a failure. */
interface LiveSession {
  mode: 'liveDrop' | 'liveDyno';
  /** Set for a single-end session; a full-bike session has `setup` instead. */
  tuning?: SuspensionTuningParams;
  setup?: BikeSetupTuning;
  drop?: LiveDropConfig;
  dyno?: LiveDynoConfig;
  paused: boolean;
  /** The worker reported an error, or crashed, and no longer holds this session. */
  lost: boolean;
}

function scheduleNextFrame(cb: () => void): number {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(cb);
  }
  return setTimeout(cb, 0) as unknown as number;
}

function cancelNextFrame(handle: number): void {
  if (typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(handle);
    return;
  }
  clearTimeout(handle);
}

/**
 * Typed client wrapping the dedicated ES-module physics Web Worker with rAF coalescing.
 */
export class PhysicsWorkerClient {
  /** Null until first needed, and after a crash until the next request respawns it. */
  private worker: Worker | null = null;
  private readonly inlineHandler: PhysicsRequestHandler | null;
  private disposed = false;

  private nextRequestId = 1;
  /** `stale` marks a solve overtaken by Live mode; its reply is discarded. */
  private inFlightPrecompute: {
    readonly requestId: number;
    readonly job: AnyPrecomputeJob;
    stale: boolean;
  } | null = null;
  private pendingPrecompute: AnyPrecomputeJob | null = null;
  private pendingPatch: PendingPatch | null = null;
  private flushHandle: number | null = null;
  private liveSession: LiveSession | null = null;
  /** Live trace and curves, rebuilt here from the changes the worker sends. */
  private readonly liveTrace = createLiveTraceWindow();
  private liveCurves: StaticCurveData | null = null;
  private readonly bikeTraces = {
    front: createLiveTraceWindow(),
    rear: createLiveTraceWindow(),
  };
  private bikeCurves: Partial<Record<SuspensionEnd, StaticCurveData>> = {};
  private readonly bikeRunListeners = new Set<BikeRunCompleteListener>();
  private readonly bikeTickListeners = new Set<BikeLiveTickListener>();

  private readonly runCompleteListeners = new Set<RunCompleteListener>();
  private readonly liveTickListeners = new Set<LiveTickListener>();
  private readonly errorListeners = new Set<WorkerErrorListener>();

  constructor() {
    if (typeof Worker !== 'undefined') {
      this.inlineHandler = null;
      this.worker = this.spawnWorker();
    } else {
      this.inlineHandler = new PhysicsRequestHandler((msg) => this.handleResponse(msg));
    }
  }

  public onRunComplete(listener: RunCompleteListener): () => void {
    this.runCompleteListeners.add(listener);
    return () => {
      this.runCompleteListeners.delete(listener);
    };
  }

  public onLiveTick(listener: LiveTickListener): () => void {
    this.liveTickListeners.add(listener);
    return () => {
      this.liveTickListeners.delete(listener);
    };
  }

  public onBikeRunComplete(listener: BikeRunCompleteListener): () => void {
    this.bikeRunListeners.add(listener);
    return () => {
      this.bikeRunListeners.delete(listener);
    };
  }

  public onBikeLiveTick(listener: BikeLiveTickListener): () => void {
    this.bikeTickListeners.add(listener);
    return () => {
      this.bikeTickListeners.delete(listener);
    };
  }

  public onError(listener: WorkerErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  /**
   * Queue a deterministic Trail Run pre-computation. At most one solve runs at a time; while it
   * runs, only the latest request is kept and starts as soon as the running solve returns.
   */
  public requestPrecomputeRun(tuning: SuspensionTuningParams, trail: TrailRunConfig): void {
    if (this.disposed) {
      return;
    }
    this.pendingPrecompute = { tuning, trail };
    this.ensureFlushScheduled();
  }

  /** Full-bike Trail Run. Shares the single-flight slot with the single-end solve. */
  public requestPrecomputeBikeRun(setup: BikeSetupTuning, trail: TrailRunConfig): void {
    if (this.disposed) {
      return;
    }
    this.pendingPrecompute = { setup, trail };
    this.ensureFlushScheduled();
  }

  /** True while a newer Trail Run request is still waiting to be solved. */
  public hasPendingPrecompute(): boolean {
    return this.pendingPrecompute !== null;
  }

  /** Start real-time Live Drop Test or Live Dyno Shaker mode. */
  public startLive(
    mode: 'liveDrop' | 'liveDyno',
    tuning: SuspensionTuningParams,
    drop?: LiveDropConfig,
    dyno?: LiveDynoConfig,
  ): void {
    if (this.disposed) {
      return;
    }
    this.beginLive();
    this.liveSession = { mode, tuning, drop, dyno, paused: false, lost: false };
    const requestId = this.nextRequestId++;
    this.dispatch({ type: 'START_LIVE', requestId, mode, tuning, drop, dyno });
  }

  /** Start a Live Drop Test on the full bike. */
  public startLiveBike(setup: BikeSetupTuning, drop?: LiveDropConfig): void {
    if (this.disposed) {
      return;
    }
    this.beginLive();
    this.bikeCurves = {};
    this.liveSession = { mode: 'liveDrop', setup, drop, paused: false, lost: false };
    const requestId = this.nextRequestId++;
    this.dispatch({ type: 'START_LIVE_BIKE', requestId, mode: 'liveDrop', setup, drop });
  }

  /** Hot-patch the running full-bike drop, coalesced like patchLiveParams. */
  public patchLiveBikeParams(setup: BikeSetupTuning): void {
    if (this.disposed) {
      return;
    }
    if (this.liveSession) {
      this.liveSession.setup = setup;
    }
    this.pendingPatch = { setup };
    this.ensureFlushScheduled();
  }

  private beginLive(): void {
    this.pendingPatch = null;
    // Starting Live mode invalidates every outstanding Trail Run solve (ISS-029)
    this.pendingPrecompute = null;
    if (this.inFlightPrecompute) {
      this.inFlightPrecompute.stale = true;
    }
  }

  /** Stop the active Live streaming loop. */
  public stopLive(): void {
    if (this.disposed) {
      return;
    }
    this.pendingPatch = null;
    this.liveSession = null;
    this.dispatch({ type: 'STOP_LIVE' });
  }

  /**
   * Freeze (or continue) live time without ending the session. Patches still apply while paused,
   * and resuming continues from the paused timestamp.
   */
  public setLivePaused(paused: boolean): void {
    const session = this.liveSession;
    if (this.disposed || !session || session.paused === paused) {
      return;
    }
    session.paused = paused;
    if (session.lost) {
      if (!paused) {
        this.restartLostSession(session);
      }
      return;
    }
    this.dispatch({ type: paused ? 'PAUSE_LIVE' : 'RESUME_LIVE' });
  }

  /**
   * Patch Live Mode parameters in-place without resetting solver state,
   * coalesced to at most 1 RPC per animation frame.
   */
  public patchLiveParams(tuning: SuspensionTuningParams, dyno?: LiveDynoConfig): void {
    if (this.disposed) {
      return;
    }
    if (this.liveSession) {
      this.liveSession.tuning = tuning;
      this.liveSession.dyno = dyno ?? this.liveSession.dyno;
    }
    this.pendingPatch = { tuning, dyno };
    this.ensureFlushScheduled();
  }

  /** Trigger an immediate atomic Drop Test reset from `dropHeight_m` [0.5..2.0 m]. */
  public triggerDrop(dropHeight_m: number): void {
    if (this.disposed) {
      return;
    }
    const session = this.liveSession;
    if (session) {
      session.drop = { dropHeight_m };
      if (session.lost) {
        this.restartLostSession(session);
        return;
      }
    }
    this.dispatch({ type: 'TRIGGER_DROP', dropHeight_m });
  }

  /** Terminate the worker and cancel any queued frame flushes. */
  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    if (this.flushHandle !== null) {
      cancelNextFrame(this.flushHandle);
      this.flushHandle = null;
    }
    this.inFlightPrecompute = null;
    this.pendingPrecompute = null;
    this.pendingPatch = null;
    this.liveSession = null;

    this.inlineHandler?.stopLive();
    this.terminateWorker();

    this.runCompleteListeners.clear();
    this.liveTickListeners.clear();
    this.errorListeners.clear();
    this.bikeRunListeners.clear();
    this.bikeTickListeners.clear();
  }

  private spawnWorker(): Worker {
    const worker = new Worker(new URL('./physics.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent<PhysicsResponse>) => {
      this.handleResponse(ev.data);
    };
    worker.onerror = (ev: ErrorEvent) => {
      this.handleWorkerCrash(ev.message || 'Physics worker runtime error');
    };
    worker.onmessageerror = () => {
      this.handleWorkerCrash('Physics worker sent an unreadable message');
    };
    return worker;
  }

  private terminateWorker(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.onmessageerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }

  /**
   * An uncaught worker error leaves its state unknown, so drop the worker. The next request spawns
   * a new one; respawning only on request means a worker that fails to load cannot loop.
   */
  private handleWorkerCrash(message: string): void {
    this.terminateWorker();
    this.inFlightPrecompute = null;
    if (this.liveSession) {
      this.liveSession.lost = true;
    }
    this.emitError({ type: 'ERROR', message });
    if (this.pendingPrecompute) {
      this.ensureFlushScheduled();
    }
  }

  private restartLostSession(session: LiveSession): void {
    const { mode, tuning, setup, drop, dyno, paused } = session;
    if (setup) {
      this.startLiveBike(setup, drop);
    } else if (tuning) {
      this.startLive(mode, tuning, drop, dyno);
    }
    this.setLivePaused(paused);
  }

  private ensureFlushScheduled(): void {
    if (this.flushHandle !== null) {
      return;
    }
    this.flushHandle = scheduleNextFrame(() => {
      this.flushHandle = null;
      if (this.disposed) {
        return;
      }
      this.startPendingPrecompute();

      if (this.pendingPatch) {
        const patch = this.pendingPatch;
        this.pendingPatch = null;
        if (this.liveSession?.lost) {
          this.restartLostSession(this.liveSession);
          return;
        }
        this.dispatch(
          'setup' in patch
            ? { type: 'PATCH_BIKE_PARAMS', setup: patch.setup }
            : { type: 'PATCH_PARAMS', tuning: patch.tuning, dyno: patch.dyno },
        );
      }
    });
  }

  private startPendingPrecompute(): void {
    const job = this.pendingPrecompute;
    if (this.disposed || !job || this.inFlightPrecompute) {
      return;
    }
    this.pendingPrecompute = null;
    const requestId = this.nextRequestId++;
    this.inFlightPrecompute = { requestId, job, stale: false };
    this.dispatch(
      'setup' in job
        ? { type: 'PRECOMPUTE_BIKE_RUN', requestId, setup: job.setup, trail: job.trail }
        : { type: 'PRECOMPUTE_RUN', requestId, tuning: job.tuning, trail: job.trail },
    );
  }

  /** Start the waiting solve once the running one has returned. */
  private continuePrecompute(): void {
    if (this.inlineHandler) {
      // Inline solves are synchronous: yield a frame rather than recurse and block the UI thread
      if (this.pendingPrecompute) {
        this.ensureFlushScheduled();
      }
      return;
    }
    this.startPendingPrecompute();
  }

  private dispatch(msg: PhysicsRequest): void {
    if (this.inlineHandler) {
      this.inlineHandler.handle(msg);
      return;
    }
    this.worker ??= this.spawnWorker();
    this.worker.postMessage(msg);
  }

  private handleResponse(msg: PhysicsResponse): void {
    if (this.disposed) {
      return;
    }
    switch (msg.type) {
      case 'RUN_COMPLETE':
      case 'BIKE_RUN_COMPLETE': {
        const inFlight = this.inFlightPrecompute;
        if (msg.requestId !== inFlight?.requestId) {
          return;
        }
        this.inFlightPrecompute = null;
        if (!inFlight.stale) {
          if (msg.type === 'RUN_COMPLETE') {
            for (const listener of this.runCompleteListeners) {
              listener(msg, inFlight.job as PrecomputeJob);
            }
          } else {
            for (const listener of this.bikeRunListeners) {
              listener(msg, inFlight.job as BikePrecomputeJob);
            }
          }
        }
        this.continuePrecompute();
        break;
      }

      case 'BIKE_LIVE_DELTA': {
        if (this.liveSession) {
          this.liveSession.lost = false;
        }
        this.applyBikeLiveDelta(msg);
        break;
      }

      case 'LIVE_DELTA': {
        if (this.liveSession) {
          // Messages arrive in order, so a tick after an error comes from a newer, healthy session
          this.liveSession.lost = false;
        }
        this.applyLiveDelta(msg);
        break;
      }

      case 'ERROR': {
        if (msg.requestId !== undefined && msg.requestId === this.inFlightPrecompute?.requestId) {
          const { stale } = this.inFlightPrecompute;
          this.inFlightPrecompute = null;
          if (!stale) {
            this.emitError(msg);
          }
          this.continuePrecompute();
          break;
        }
        // Every other failure ended the worker's live session
        if (this.liveSession) {
          this.liveSession.lost = true;
        }
        this.emitError(msg);
        break;
      }
    }
  }

  private applyLiveDelta(msg: LiveDeltaResponse): void {
    this.liveTrace.applyBatch(msg.trace);
    this.liveCurves = msg.curves ?? this.liveCurves;
    if (!this.liveCurves) {
      return;
    }
    const tick: LiveTickResponse = {
      type: 'LIVE_TICK',
      staticSag: msg.staticSag,
      curves: this.liveCurves,
      packet: {
        timestamp_s: msg.timestamp_s,
        latest: msg.latest,
        traceSampleCount: this.liveTrace.count,
        traceSlab: this.liveTrace.viewSlab(),
      },
    };
    for (const listener of this.liveTickListeners) {
      listener(tick);
    }
  }

  private applyBikeLiveDelta(msg: BikeLiveDeltaResponse): void {
    const endTick = (end: SuspensionEnd) => {
      const delta = msg.ends[end];
      const trace = this.bikeTraces[end];
      trace.applyBatch(delta.trace);
      const curves = delta.curves ?? this.bikeCurves[end];
      if (!curves) {
        return null;
      }
      this.bikeCurves[end] = curves;
      return {
        staticSag: delta.staticSag,
        curves,
        packet: {
          timestamp_s: msg.timestamp_s,
          latest: delta.latest,
          traceSampleCount: trace.count,
          traceSlab: trace.viewSlab(),
        },
      };
    };
    const front = endTick('front');
    const rear = endTick('rear');
    if (!front || !rear) {
      return;
    }
    const tick: BikeLiveTickResponse = {
      type: 'BIKE_LIVE_TICK',
      ends: { front, rear },
      chassis: msg.chassis,
    };
    for (const listener of this.bikeTickListeners) {
      listener(tick);
    }
  }

  private emitError(msg: WorkerErrorResponse): void {
    for (const listener of this.errorListeners) {
      listener(msg);
    }
  }
}

let singletonClient: PhysicsWorkerClient | null = null;

/** Lazy singleton access to the shared PhysicsWorkerClient instance. */
export function getPhysicsWorkerClient(): PhysicsWorkerClient {
  if (!singletonClient) {
    singletonClient = new PhysicsWorkerClient();
  }
  return singletonClient;
}
