import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRAIL_SCENARIOS, getDefaultTuningForPlatform } from '../src/data/models';
import type { WorkerRequest, WorkerResponse } from '../src/types/contracts';
import { PhysicsWorkerClient } from '../src/worker/workerClient';

const FRAME_MS = 16;
const SOLVE_MS = 60; // longer than one frame, as on real hardware

/** Single-threaded worker stand-in: solves queue up and each takes SOLVE_MS. */
class SlowWorker {
  public static instances: SlowWorker[] = [];
  public onmessage: ((ev: { data: WorkerResponse }) => void) | null = null;
  public onerror: ((ev: { message: string }) => void) | null = null;
  public readonly requests: WorkerRequest[] = [];
  public terminated = false;
  public failNextSolve = false;
  private freeAt_ms = 0;

  constructor() {
    SlowWorker.instances.push(this);
  }

  public postMessage(msg: WorkerRequest): void {
    this.requests.push(msg);
    if (msg.type !== 'PRECOMPUTE_RUN') return;
    this.freeAt_ms = Math.max(this.freeAt_ms, Date.now()) + SOLVE_MS;
    const { requestId } = msg;
    const response = (
      this.failNextSolve
        ? { type: 'ERROR', requestId, message: 'solver failed' }
        : { type: 'RUN_COMPLETE', requestId }
    ) as WorkerResponse;
    this.failNextSolve = false;
    setTimeout(() => {
      if (!this.terminated) this.onmessage?.({ data: response });
    }, this.freeAt_ms - Date.now());
  }

  public terminate(): void {
    this.terminated = true;
  }
}

const base = getDefaultTuningForPlatform('fox38');
const trail = {
  scenarioId: 'mixedEnduro' as const,
  riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
};
const tuningAt = (i: number) => ({ ...base, riderMass_kg: 60 + i * 0.1 });

describe('PhysicsWorkerClient request scheduling', () => {
  let client: PhysicsWorkerClient;

  beforeEach(() => {
    vi.useFakeTimers();
    SlowWorker.instances = [];
    vi.stubGlobal('Worker', SlowWorker);
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, FRAME_MS));
    vi.stubGlobal('cancelAnimationFrame', (h: number) => clearTimeout(h));
    client = new PhysicsWorkerClient();
  });

  afterEach(() => {
    client.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('ISS-007: a 4 s drag shows results throughout and settles on the last input', () => {
    const shown: { at_ms: number; mass_kg: number }[] = [];
    client.onRunComplete((_msg, job) => {
      shown.push({ at_ms: Date.now(), mass_kg: job.tuning.riderMass_kg });
    });

    const start_ms = Date.now();
    for (let i = 0; i < 126; i++) {
      client.requestPrecomputeRun(tuningAt(i), trail);
      vi.advanceTimersByTime(32);
    }
    const release_ms = Date.now();
    vi.advanceTimersByTime(10_000);

    const times = [start_ms, ...shown.map((s) => s.at_ms)];
    const longestGap_ms = Math.max(...times.slice(1).map((t, i) => t - times[i]!));
    expect(longestGap_ms).toBeLessThanOrEqual(2 * SOLVE_MS);
    // Results move forward only, and each reports the inputs that produced it
    expect(shown.map((s) => s.mass_kg)).toEqual(shown.map((s) => s.mass_kg).sort((a, b) => a - b));
    expect(shown.at(-1)!.mass_kg).toBe(tuningAt(125).riderMass_kg);
    expect(shown.at(-1)!.at_ms - release_ms).toBeLessThanOrEqual(2 * SOLVE_MS + FRAME_MS);
    expect(client.hasPendingPrecompute()).toBe(false);
  });

  it('ISS-007: a failed solve does not block the request waiting behind it', () => {
    const masses: number[] = [];
    const errors: string[] = [];
    client.onRunComplete((_msg, job) => masses.push(job.tuning.riderMass_kg));
    client.onError((msg) => errors.push(msg.message));

    SlowWorker.instances[0]!.failNextSolve = true;
    client.requestPrecomputeRun(tuningAt(1), trail);
    vi.advanceTimersByTime(FRAME_MS);
    client.requestPrecomputeRun(tuningAt(2), trail);
    vi.advanceTimersByTime(1000);

    expect(errors).toEqual(['solver failed']);
    expect(masses).toEqual([tuningAt(2).riderMass_kg]);
  });

  it('ISS-024: a crashed worker is replaced and both run modes work again', () => {
    const masses: number[] = [];
    client.onRunComplete((_msg, job) => masses.push(job.tuning.riderMass_kg));
    client.startLive('liveDrop', base, { dropHeight_m: 1.2 });
    client.requestPrecomputeRun(tuningAt(1), trail);
    vi.advanceTimersByTime(FRAME_MS);

    const crashed = SlowWorker.instances[0]!;
    crashed.onerror?.({ message: 'boom' });
    expect(crashed.terminated).toBe(true);
    // No respawn loop: a worker that cannot load is only retried on request
    vi.advanceTimersByTime(1000);
    expect(SlowWorker.instances).toHaveLength(1);

    client.triggerDrop(1.7);
    client.requestPrecomputeRun(tuningAt(2), trail);
    vi.advanceTimersByTime(1000);

    expect(SlowWorker.instances).toHaveLength(2);
    expect(SlowWorker.instances[1]!.requests[0]).toMatchObject({
      type: 'START_LIVE',
      mode: 'liveDrop',
      tuning: base,
      drop: { dropHeight_m: 1.7 },
    });
    expect(masses).toEqual([tuningAt(2).riderMass_kg]);
  });

  it('ISS-029: startLive discards the in-flight and queued Trail Run solves', () => {
    const results: number[] = [];
    const errors: string[] = [];
    client.onRunComplete((_msg, job) => results.push(job.tuning.riderMass_kg));
    client.onError((msg) => errors.push(msg.message));

    for (const fail of [false, true]) {
      SlowWorker.instances[0]!.failNextSolve = fail;
      client.requestPrecomputeRun(tuningAt(0), trail);
      vi.advanceTimersByTime(FRAME_MS);
      client.requestPrecomputeRun(tuningAt(1), trail);
      client.startLive('liveDrop', base);
      vi.advanceTimersByTime(SOLVE_MS * 4);
      client.stopLive();
    }
    expect(results).toEqual([]);
    expect(errors).toEqual([]);

    client.requestPrecomputeRun(tuningAt(2), trail);
    vi.advanceTimersByTime(FRAME_MS + SOLVE_MS);
    expect(results).toEqual([tuningAt(2).riderMass_kg]);
  });
});
