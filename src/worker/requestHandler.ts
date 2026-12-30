/**
 * Physics request handler shared by the Web Worker and the inline (no-Worker) fallback (M3-01)
 * Owns the live session: stepper, 60 Hz timer and paused state.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import { LiveSimulationStepper, runTrailSimulation } from '../physics/solvers';
import type {
  StaticCurveData,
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

export type EmitResponse = (response: WorkerResponse, transfer: Transferable[]) => void;

/** Target ~60 Hz live streaming packet emission rate. */
const LIVE_TICK_INTERVAL_MS = 16;

/**
 * Clone a contiguous SoA TelemetrySlab into a fresh transferable ArrayBuffer.
 * MUST be used for Live Mode ticks so the stepper's internal trace buffer
 * is never detached on postMessage transfer.
 */
function cloneTelemetrySlab(src: TelemetrySlab): TelemetrySlab {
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
  private stepper: LiveSimulationStepper | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = 0;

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
    this.guardLive(
      () => this.handleLive(msg),
      msg.type === 'START_LIVE' ? msg.requestId : undefined,
    );
  }

  /** End the live session and its timer. */
  public stopLive(): void {
    this.stopTimer();
    this.stepper = null;
  }

  private handleLive(msg: Exclude<PhysicsRequest, { type: 'PRECOMPUTE_RUN' }>): void {
    if (msg.type === 'START_LIVE') {
      this.stopLive();
      this.stepper = new LiveSimulationStepper(msg.mode, msg.tuning, msg.drop, msg.dyno);
      // Emit the initial frame immediately so the UI updates without waiting 16 ms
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
        stepper.patchParams(msg.tuning, msg.dyno);
        this.emitLiveTick(stepper);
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

  private emitLiveTick(stepper: LiveSimulationStepper): void {
    const packet = stepper.getPacket();
    const traceSlab = cloneTelemetrySlab(packet.traceSlab);
    // Transfer ONLY the cloned trace buffer; the stepper keeps its own slab and curves
    this.emit(
      {
        type: 'LIVE_TICK',
        staticSag: stepper.getStaticSag(),
        curves: stepper.getCurves(),
        packet: {
          timestamp_s: packet.timestamp_s,
          latest: { ...packet.latest },
          traceSampleCount: packet.traceSampleCount,
          traceSlab,
        },
      },
      [traceSlab.buffer],
    );
  }
}
