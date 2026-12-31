/** M6-05: worker messages and KPIs for both ends (runs the inline handler, the same code as the Worker). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform, TRAIL_SCENARIOS } from '../src/data/models';
import type { BikeSetupTuning, TrailRunConfig } from '../src/types/contracts';
import {
  type BikeLiveTickResponse,
  type BikeRunCompleteResponse,
  PhysicsWorkerClient,
} from '../src/worker/workerClient';

const setup: BikeSetupTuning = {
  front: getDefaultTuningForPlatform('fox38'),
  rear: getDefaultTuningForPlatform('superDeluxeCoil'),
};
const trail: TrailRunConfig = {
  scenarioId: 'mixedEnduro',
  riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
};

afterEach(() => vi.useRealTimers());

describe('full-bike worker messages', () => {
  it('solves both ends, the chassis and rider g in one run', async () => {
    const client = new PhysicsWorkerClient();
    const done = new Promise<BikeRunCompleteResponse>((resolve) =>
      client.onBikeRunComplete((msg) => resolve(msg)),
    );
    client.requestPrecomputeBikeRun(setup, trail);
    const msg = await done;
    client.dispose();
    const n = msg.chassis.sampleCount;
    expect(msg.ends.front.slab.sampleCount).toBe(n);
    expect(msg.ends.rear.slab.sampleCount).toBe(n);
    expect(msg.ends.front.kpis.peakTravelPct).toBeGreaterThan(20);
    expect(msg.ends.rear.kpis.peakTravelPct).toBeGreaterThan(20);
    expect(msg.riderKpis.peakRiderAccG).toBeGreaterThan(0.1);
    expect(msg.riderKpis.rmsRiderAccG).toBeLessThan(msg.riderKpis.peakRiderAccG);
    // Wall time depends on the machine and on the other test files running beside this one (CI has
    // seen 717 ms), so this only catches a runaway solve. Gate 4 item 8 (< 100 ms) is measured apart.
    expect(msg.computeTime_ms).toBeLessThan(5000);
  });

  it('keeps one solve in flight across both kinds, latest request wins', async () => {
    const client = new PhysicsWorkerClient();
    const seen: string[] = [];
    client.onBikeRunComplete((_msg, job) => seen.push(`bike:${job.setup.front.lscClicksOut}`));
    client.onRunComplete(() => seen.push('single'));
    client.requestPrecomputeRun(setup.front, trail);
    client.requestPrecomputeBikeRun(
      { ...setup, front: { ...setup.front, lscClicksOut: 1 } },
      trail,
    );
    client.requestPrecomputeBikeRun(
      { ...setup, front: { ...setup.front, lscClicksOut: 2 } },
      trail,
    );
    await vi.waitFor(() => expect(seen).toContain('bike:2'), { timeout: 10_000 });
    client.dispose();
    expect(seen).toEqual(['bike:2']);
  });

  it('streams a full-bike drop, patches it and replays it', async () => {
    vi.useFakeTimers();
    const client = new PhysicsWorkerClient();
    const ticks: { t: number; front: number; rear: number; rider: number; n: number }[] = [];
    client.onBikeLiveTick((m: BikeLiveTickResponse) =>
      ticks.push({
        t: m.ends.front.packet.timestamp_s,
        front: m.ends.front.packet.latest.unsprungZ_m,
        rear: m.ends.rear.packet.latest.unsprungZ_m,
        rider: m.chassis.riderHeave_m,
        n: m.ends.rear.packet.traceSampleCount,
      }),
    );
    client.startLiveBike(setup, { dropHeight_m: 1.5 });
    expect(ticks[0]).toMatchObject({ t: 0, n: 1 });
    expect(ticks[0]!.front).toBeCloseTo(1.5, 9);
    expect(ticks[0]!.rear).toBeCloseTo(1.5, 9);
    await vi.advanceTimersByTimeAsync(200);
    expect(ticks.at(-1)!.t).toBeGreaterThan(0.1);
    expect(ticks.at(-1)!.n).toBeGreaterThan(50);

    client.setLivePaused(true);
    const pausedAt = ticks.at(-1)!.t;
    client.patchLiveBikeParams({ ...setup, front: { ...setup.front, lscClicksOut: 0 } });
    await vi.advanceTimersByTimeAsync(100);
    expect(ticks.at(-1)!.t).toBe(pausedAt);

    client.triggerDrop(1);
    expect(ticks.at(-1)).toMatchObject({ t: 0, n: 1 });
    client.stopLive();
    const count = ticks.length;
    await vi.advanceTimersByTimeAsync(100);
    expect(ticks.length).toBe(count);
    client.dispose();
  });

  it('reports a bad setup as an error, not a crash', async () => {
    const client = new PhysicsWorkerClient();
    const errors: string[] = [];
    client.onError((e) => errors.push(e.message));
    client.startLiveBike({ front: setup.rear, rear: setup.rear });
    expect(errors[0]).toMatch(/front platform/);
    client.requestPrecomputeBikeRun({ front: setup.rear, rear: setup.rear }, trail);
    await vi.waitFor(() => expect(errors).toHaveLength(2));
    client.dispose();
  });
});
