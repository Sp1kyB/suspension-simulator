import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FullBikeLiveStepper, LiveSimulationStepper } from '../src/physics/solvers';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import type { WorkerRequest, WorkerResponse } from '../src/types/contracts';
import { installMinimalDomShim } from './helpers/minimalDomShim';

// App wiring, client and the real worker entry run end to end; only the views are stubbed.
let dropNow: (height_m: number) => void = () => {};
vi.mock('../src/ui/DashboardLayout', () => ({
  DashboardLayout: (props: { onTriggerDrop: (height_m: number) => void }) => {
    dropNow = props.onTriggerDrop;
    return null;
  },
}));
vi.mock('../src/scene/SimViewportCanvas', () => ({ SimViewportCanvas: () => null }));

interface WorkerScope {
  onmessage: ((ev: { data: WorkerRequest }) => void) | null;
  postMessage: (msg: WorkerResponse) => void;
}
const workerScope = globalThis as unknown as WorkerScope;

/** When set, Trail Run replies are parked here instead of being delivered. */
let heldSolves: (() => void)[] | null = null;

/** Runs src/worker/physics.worker.ts in this realm behind the Worker interface. */
class InRealmWorker {
  public onmessage: ((ev: { data: WorkerResponse }) => void) | null = null;
  constructor() {
    workerScope.postMessage = (msg) => {
      const deliver = () => this.onmessage?.({ data: msg });
      if (msg.type === 'BIKE_RUN_COMPLETE' && heldSolves) {
        heldSolves.push(deliver);
      } else {
        deliver();
      }
    };
  }
  public postMessage(msg: WorkerRequest): void {
    workerScope.onmessage?.({ data: msg });
  }
  public terminate(): void {}
}

const run = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const store = () => useSimConfigStore.getState();
const frame = () => playbackController.getFrameView();

describe('Live session lifecycle through App', () => {
  let restoreDom: () => void;
  let root: Root;

  beforeAll(async () => {
    restoreDom = installMinimalDomShim();
    vi.stubGlobal('Worker', InRealmWorker);
    await import('../src/worker/physics.worker');
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    restoreDom();
  });

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 16));
    const { default: App } = await import('../src/App');
    store().setPlatform('fox38');
    store().setLiveDynoRunning(true);
    store().setSimulationMode('liveDyno');
    root = createRoot(document.createElement('div'));
    act(() => root.render(<App />));
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('ISS-029: a Trail Run solve landing after the switch to Live changes nothing', () => {
    act(() => store().setSimulationMode('trailRun'));
    run(100);
    heldSolves = [];
    act(() => store().updateTuning({ airPsi: store().tuning.airPsi + 20 }));
    run(100);
    expect(heldSolves).toHaveLength(1);

    act(() => store().setSimulationMode('liveDrop'));
    run(100);
    const { kpis, staticSag, computeTime_ms, kpisContext } = store();
    act(() => heldSolves!.forEach((deliver) => deliver()));
    heldSolves = null;

    expect(store().kpis).toBe(kpis);
    expect(store().staticSag).toBe(staticSag);
    expect(store().computeTime_ms).toBe(computeTime_ms);
    expect(store().kpisContext).toBe(kpisContext);
    expect(store().isComputing).toBe(false);
  });

  it('ISS-025: pausing freezes time, still applies edits, and resumes from the same instant', () => {
    run(1000);
    act(() => store().setLiveDynoRunning(false));
    run(100);
    const pausedAt_s = frame().playheadTime_s;
    expect(pausedAt_s).toBeGreaterThan(0.9);
    run(2000);
    expect(frame().playheadTime_s).toBe(pausedAt_s);

    // Dial edit updates the curves
    const forceBefore_N = playbackController.getActiveCurves()!.staticSpringForce_N[64]!;
    act(() => store().updateTuning({ airPsi: store().tuning.airPsi + 20 }));
    run(100);
    expect(playbackController.getActiveCurves()!.staticSpringForce_N[64]!).toBeGreaterThan(
      forceBefore_N * 1.05,
    );

    // Shaker edit updates the pose at the frozen instant
    const strokeBefore_m = frame().bikePose.frontStroke_m;
    act(() => store().setLiveDynoConfig({ midStrokeBiasFraction: 0.6 }));
    run(100);
    expect(frame().bikePose.frontStroke_m - strokeBefore_m).toBeCloseTo(0.2 * 0.17, 6);
    expect(frame().playheadTime_s).toBe(pausedAt_s);

    act(() => store().setLiveDynoRunning(true));
    run(160);
    expect(frame().playheadTime_s - pausedAt_s).toBeGreaterThan(0.1);
    expect(frame().playheadTime_s - pausedAt_s).toBeLessThan(0.2);
  });

  it('ISS-025: changing the model while paused shows the new model and stays paused', () => {
    run(500);
    act(() => store().setLiveDynoRunning(false));
    act(() => store().setPlatform('floatX2'));
    run(100);
    expect(playbackController.getActiveTuning()!.platformId).toBe('floatX2');
    expect(playbackController.getActiveCurves()!.stroke_mm.at(-1)).toBeCloseTo(65, 3);
    const t_s = frame().playheadTime_s;
    run(1000);
    expect(frame().playheadTime_s).toBe(t_s);
  });

  it('ISS-024: "Drop Now" restarts live mode after the solver throws', () => {
    act(() => store().setSimulationMode('liveDrop'));
    run(200);
    vi.spyOn(FullBikeLiveStepper.prototype, 'advance').mockImplementationOnce(() => {
      throw new Error('Non-finite acceleration');
    });
    run(100);
    expect(store().workerError).toBe('Non-finite acceleration');
    const frozenAt_s = frame().playheadTime_s;
    run(500);
    expect(frame().playheadTime_s).toBe(frozenAt_s);

    act(() => dropNow(1.5));
    expect(store().workerError).toBeNull();
    expect(frame().current.unsprungZ_m).toBeCloseTo(1.5, 6);
    run(320);
    expect(frame().playheadTime_s).toBeGreaterThan(0.25);
    expect(frame().current.unsprungZ_m).toBeLessThan(1.2);
  });

  it('ISS-024: a dial edit also restarts live mode after the solver throws', () => {
    run(200);
    vi.spyOn(LiveSimulationStepper.prototype, 'advance').mockImplementationOnce(() => {
      throw new Error('Non-finite acceleration');
    });
    run(100);
    expect(store().workerError).toBe('Non-finite acceleration');

    act(() => store().updateTuning({ lscClicksOut: 5 }));
    run(320);
    expect(store().workerError).toBeNull();
    const t_s = frame().playheadTime_s;
    run(160);
    expect(frame().playheadTime_s).toBeGreaterThan(t_s);
  });
});
