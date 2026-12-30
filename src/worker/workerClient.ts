/**
 * Main-Thread Typed Physics Web Worker RPC Bridge & Frame Coalescer (M3-01)
 * Coalesces rapid slider drags to at most 1 pre-compute or live patch per animation frame
 * and discards stale out-of-order RUN_COMPLETE responses.
 *
 * Includes a safe inline fallback when `Worker` is unavailable (e.g. Node/Vitest).
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import { LiveSimulationStepper, runTrailSimulation } from '../physics/solvers';
import type {
  LiveDropConfig,
  LiveDynoConfig,
  SuspensionTuningParams,
  TelemetrySlab,
  TrailRunConfig,
  WorkerRequest,
  WorkerResponse,
} from '../types/contracts';

export type RunCompleteResponse = Extract<WorkerResponse, { type: 'RUN_COMPLETE' }>;
export type LiveTickResponse = Extract<WorkerResponse, { type: 'LIVE_TICK' }>;
export type WorkerErrorResponse = Extract<WorkerResponse, { type: 'ERROR' }>;

export type RunCompleteListener = (msg: RunCompleteResponse) => void;
export type LiveTickListener = (msg: LiveTickResponse) => void;
export type WorkerErrorListener = (msg: WorkerErrorResponse) => void;

type PendingPrecompute = {
  readonly tuning: SuspensionTuningParams;
  readonly trail: TrailRunConfig;
};

type PendingPatch = {
  readonly tuning: SuspensionTuningParams;
  readonly dyno?: LiveDynoConfig;
};

const LIVE_FALLBACK_INTERVAL_MS = 16;

function cloneSlabInline(src: TelemetrySlab): TelemetrySlab {
  const buffer = src.buffer.slice(0);
  const bytesPerChannel = src.sampleCount * Float32Array.BYTES_PER_ELEMENT;
  const view = (idx: number) => new Float32Array(buffer, idx * bytesPerChannel, src.sampleCount);

  return {
    buffer,
    sampleCount: src.sampleCount,
    sampleRate_Hz: src.sampleRate_Hz,
    duration_s: src.duration_s,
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
  };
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
  private readonly worker: Worker | null;
  private disposed = false;

  private nextRequestId = 1;
  private latestPrecomputeRequestId = 0;

  private pendingPrecompute: PendingPrecompute | null = null;
  private pendingPatch: PendingPatch | null = null;
  private flushHandle: number | null = null;

  private readonly runCompleteListeners = new Set<RunCompleteListener>();
  private readonly liveTickListeners = new Set<LiveTickListener>();
  private readonly errorListeners = new Set<WorkerErrorListener>();

  // Inline fallback state (used only when global Worker is undefined)
  private fallbackStepper: LiveSimulationStepper | null = null;
  private fallbackTimerId: ReturnType<typeof setInterval> | null = null;
  private fallbackLastTickMs = 0;

  constructor() {
    if (typeof Worker !== 'undefined') {
      this.worker = new Worker(new URL('./physics.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        this.handleResponse(ev.data);
      };
      this.worker.onerror = (ev: ErrorEvent) => {
        this.emitError({
          type: 'ERROR',
          message: ev.message || 'Physics worker runtime error',
        });
      };
    } else {
      this.worker = null;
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

  public onError(listener: WorkerErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  /**
   * Queue a deterministic Trail Run pre-computation, coalesced to at most 1 RPC per frame.
   */
  public requestPrecomputeRun(tuning: SuspensionTuningParams, trail: TrailRunConfig): void {
    if (this.disposed) {
      return;
    }
    this.pendingPrecompute = { tuning, trail };
    this.ensureFlushScheduled();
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
    this.pendingPatch = null;
    const requestId = this.nextRequestId++;
    this.dispatch({ type: 'START_LIVE', requestId, mode, tuning, drop, dyno });
  }

  /** Stop the active Live streaming loop. */
  public stopLive(): void {
    if (this.disposed) {
      return;
    }
    this.pendingPatch = null;
    this.dispatch({ type: 'STOP_LIVE' });
  }

  /**
   * Patch Live Mode parameters in-place without resetting solver state,
   * coalesced to at most 1 RPC per animation frame.
   */
  public patchLiveParams(tuning: SuspensionTuningParams, dyno?: LiveDynoConfig): void {
    if (this.disposed) {
      return;
    }
    this.pendingPatch = { tuning, dyno };
    this.ensureFlushScheduled();
  }

  /** Trigger an immediate atomic Drop Test reset from `dropHeight_m` [0.5..2.0 m]. */
  public triggerDrop(dropHeight_m: number): void {
    if (this.disposed) {
      return;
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
    this.pendingPrecompute = null;
    this.pendingPatch = null;

    this.stopFallbackLive();
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
    }

    this.runCompleteListeners.clear();
    this.liveTickListeners.clear();
    this.errorListeners.clear();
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

      if (this.pendingPrecompute) {
        const job = this.pendingPrecompute;
        this.pendingPrecompute = null;
        const requestId = this.nextRequestId++;
        this.latestPrecomputeRequestId = requestId;
        this.dispatch({
          type: 'PRECOMPUTE_RUN',
          requestId,
          tuning: job.tuning,
          trail: job.trail,
        });
      }

      if (this.pendingPatch) {
        const patch = this.pendingPatch;
        this.pendingPatch = null;
        this.dispatch({
          type: 'PATCH_PARAMS',
          tuning: patch.tuning,
          dyno: patch.dyno,
        });
      }
    });
  }

  private dispatch(msg: WorkerRequest): void {
    if (this.worker) {
      this.worker.postMessage(msg);
      return;
    }
    this.dispatchInlineFallback(msg);
  }

  private handleResponse(msg: WorkerResponse): void {
    if (this.disposed) {
      return;
    }
    switch (msg.type) {
      case 'RUN_COMPLETE': {
        // Drop obsolete responses superseded by a newer slider drag
        if (msg.requestId < this.latestPrecomputeRequestId) {
          return;
        }
        for (const listener of this.runCompleteListeners) {
          listener(msg);
        }
        break;
      }

      case 'LIVE_TICK': {
        for (const listener of this.liveTickListeners) {
          listener(msg);
        }
        break;
      }

      case 'ERROR': {
        this.emitError(msg);
        break;
      }
    }
  }

  private emitError(msg: WorkerErrorResponse): void {
    for (const listener of this.errorListeners) {
      listener(msg);
    }
  }

  private stopFallbackLive(): void {
    if (this.fallbackTimerId !== null) {
      clearInterval(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    this.fallbackStepper = null;
  }

  private emitFallbackLiveTick(): void {
    if (!this.fallbackStepper) {
      return;
    }
    const packet = this.fallbackStepper.getPacket();
    this.handleResponse({
      type: 'LIVE_TICK',
      staticSag: this.fallbackStepper.getStaticSag(),
      curves: this.fallbackStepper.getCurves(),
      packet: {
        timestamp_s: packet.timestamp_s,
        latest: { ...packet.latest },
        traceSampleCount: packet.traceSampleCount,
        traceSlab: cloneSlabInline(packet.traceSlab),
      },
    });
  }

  private dispatchInlineFallback(msg: WorkerRequest): void {
    const requestId =
      msg.type === 'PRECOMPUTE_RUN' || msg.type === 'START_LIVE' ? msg.requestId : undefined;
    try {
      switch (msg.type) {
        case 'PRECOMPUTE_RUN': {
          const result = runTrailSimulation(msg.tuning, msg.trail);
          this.handleResponse({
            type: 'RUN_COMPLETE',
            requestId: msg.requestId,
            staticSag: result.staticSag,
            kpis: result.kpis,
            curves: result.curves,
            slab: result.slab,
            computeTime_ms: result.computeTime_ms,
          });
          break;
        }

        case 'START_LIVE': {
          this.stopFallbackLive();
          this.fallbackStepper = new LiveSimulationStepper(
            msg.mode,
            msg.tuning,
            msg.drop,
            msg.dyno,
          );
          this.fallbackLastTickMs =
            typeof performance !== 'undefined' ? performance.now() : Date.now();
          this.emitFallbackLiveTick();
          this.fallbackTimerId = setInterval(() => {
            if (!this.fallbackStepper) {
              return;
            }
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const dtWall_s = Math.max(0, (now - this.fallbackLastTickMs) / 1000);
            this.fallbackLastTickMs = now;
            this.fallbackStepper.advance(dtWall_s);
            this.emitFallbackLiveTick();
          }, LIVE_FALLBACK_INTERVAL_MS);
          break;
        }

        case 'STOP_LIVE': {
          this.stopFallbackLive();
          break;
        }

        case 'PATCH_PARAMS': {
          if (this.fallbackStepper) {
            this.fallbackStepper.patchParams(msg.tuning, msg.dyno);
            this.emitFallbackLiveTick();
          }
          break;
        }

        case 'TRIGGER_DROP': {
          if (this.fallbackStepper) {
            this.fallbackStepper.triggerDrop(msg.dropHeight_m);
            this.fallbackLastTickMs =
              typeof performance !== 'undefined' ? performance.now() : Date.now();
            this.emitFallbackLiveTick();
          }
          break;
        }
      }
    } catch (err) {
      this.emitError({
        type: 'ERROR',
        requestId,
        message: err instanceof Error ? err.message : String(err),
      });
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
