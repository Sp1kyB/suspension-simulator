/**
 * Dedicated ES-Module Physics Web Worker (M3-01)
 * Runs deterministic Trail Run pre-computation (1000/4000 Hz adaptive RK4) and
 * 60 Hz real-time Live Dyno / Drop streaming completely off the main UI thread.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import { LiveSimulationStepper, runTrailSimulation } from '../physics/solvers';
import type {
  LiveDropConfig,
  LiveDynoConfig,
  StaticCurveData,
  TelemetrySlab,
  WorkerRequest,
  WorkerResponse,
} from '../types/contracts';

interface WorkerScopeMinimal {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null;
}

const workerScope = globalThis as unknown as WorkerScopeMinimal;

/** Target ~60 Hz live streaming packet emission rate. */
const LIVE_TICK_INTERVAL_MS = 16;

let liveStepper: LiveSimulationStepper | null = null;
let liveTimerId: ReturnType<typeof setInterval> | null = null;
let lastTickMs = 0;

/**
 * Clone a contiguous SoA TelemetrySlab into a fresh transferable ArrayBuffer.
 * MUST be used for Live Mode ticks so the worker's internal ring/trace buffer
 * is never detached on postMessage transfer.
 */
function cloneTelemetrySlabForTransfer(src: TelemetrySlab): TelemetrySlab {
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

function collectUniqueCurveBuffers(curves: StaticCurveData, exclude?: ArrayBuffer): Transferable[] {
  const seen = new Set<ArrayBuffer>();
  if (exclude) {
    seen.add(exclude);
  }
  const buffers: Transferable[] = [];
  const candidates = [
    curves.stroke_mm.buffer,
    curves.staticSpringForce_N.buffer,
    curves.dynamicSpringForce_N.buffer,
    curves.velocity_mps.buffer,
    curves.damperForce_N.buffer,
    curves.hboForceAt90Pct_N.buffer,
  ];
  for (const buf of candidates) {
    if (buf instanceof ArrayBuffer && !seen.has(buf)) {
      seen.add(buf);
      buffers.push(buf);
    }
  }
  return buffers;
}

function stopLiveLoop(): void {
  if (liveTimerId !== null) {
    clearInterval(liveTimerId);
    liveTimerId = null;
  }
  liveStepper = null;
}

function emitLiveTick(): void {
  if (!liveStepper) {
    return;
  }

  const packet = liveStepper.getPacket();
  const clonedSlab = cloneTelemetrySlabForTransfer(packet.traceSlab);

  const response: WorkerResponse = {
    type: 'LIVE_TICK',
    staticSag: liveStepper.getStaticSag(),
    curves: liveStepper.getCurves(),
    packet: {
      timestamp_s: packet.timestamp_s,
      latest: { ...packet.latest },
      traceSampleCount: packet.traceSampleCount,
      traceSlab: clonedSlab,
    },
  };

  // Transfer ONLY the cloned traceSlab buffer; keep internal stepper slab and curves intact.
  workerScope.postMessage(response, [clonedSlab.buffer]);
}

function startLiveLoop(
  mode: 'liveDrop' | 'liveDyno',
  tuning: Extract<WorkerRequest, { type: 'START_LIVE' }>['tuning'],
  drop?: LiveDropConfig,
  dyno?: LiveDynoConfig,
): void {
  stopLiveLoop();
  liveStepper = new LiveSimulationStepper(mode, tuning, drop, dyno);
  lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  // Emit initial frame immediately so the UI updates without waiting 16 ms.
  emitLiveTick();

  liveTimerId = setInterval(() => {
    if (!liveStepper) {
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dtWall_s = Math.max(0, (now - lastTickMs) / 1000);
    lastTickMs = now;

    try {
      liveStepper.advance(dtWall_s);
      emitLiveTick();
    } catch (err) {
      stopLiveLoop();
      workerScope.postMessage({
        type: 'ERROR',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, LIVE_TICK_INTERVAL_MS);
}

workerScope.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  const requestId =
    msg.type === 'PRECOMPUTE_RUN' || msg.type === 'START_LIVE' ? msg.requestId : undefined;

  try {
    switch (msg.type) {
      case 'PRECOMPUTE_RUN': {
        const result = runTrailSimulation(msg.tuning, msg.trail);
        const transfer: Transferable[] = [
          result.slab.buffer,
          ...collectUniqueCurveBuffers(result.curves, result.slab.buffer),
        ];
        workerScope.postMessage(
          {
            type: 'RUN_COMPLETE',
            requestId: msg.requestId,
            staticSag: result.staticSag,
            kpis: result.kpis,
            curves: result.curves,
            slab: result.slab,
            computeTime_ms: result.computeTime_ms,
          },
          transfer,
        );
        break;
      }

      case 'START_LIVE': {
        startLiveLoop(msg.mode, msg.tuning, msg.drop, msg.dyno);
        break;
      }

      case 'STOP_LIVE': {
        stopLiveLoop();
        break;
      }

      case 'PATCH_PARAMS': {
        if (liveStepper) {
          liveStepper.patchParams(msg.tuning, msg.dyno);
          emitLiveTick();
        }
        break;
      }

      case 'TRIGGER_DROP': {
        if (liveStepper) {
          liveStepper.triggerDrop(msg.dropHeight_m);
          lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          emitLiveTick();
        }
        break;
      }
    }
  } catch (err) {
    workerScope.postMessage({
      type: 'ERROR',
      requestId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
