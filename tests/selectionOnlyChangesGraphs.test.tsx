/** M6-06 / Gate 4 item 6: selecting a component changes only what the graphs, dials and cards show. */

import { extend, createRoot as createSceneRoot } from '@react-three/fiber';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { FullBikeEnduroRig } from '../src/scene/rigs/FullBikeEnduroRig';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import type { SuspensionEnd, WorkerRequest, WorkerResponse } from '../src/types/contracts';
import { KpiTelemetryStrip } from '../src/ui/KpiTelemetryStrip';
import { installMinimalDomShim } from './helpers/minimalDomShim';

// App, client and the real worker entry run end to end; the KPI strip stands in for the dashboard
vi.mock('../src/ui/DashboardLayout', () => ({ DashboardLayout: () => <KpiTelemetryStrip /> }));
vi.mock('../src/scene/SimViewportCanvas', () => ({ SimViewportCanvas: () => null }));

extend(THREE as never);

interface WorkerScope {
  onmessage: ((ev: { data: WorkerRequest }) => void) | null;
  postMessage: (msg: WorkerResponse) => void;
}
const workerScope = globalThis as unknown as WorkerScope;

/** Every request the app sent to the worker. */
let sent: WorkerRequest[] = [];

class InRealmWorker {
  public onmessage: ((ev: { data: WorkerResponse }) => void) | null = null;
  constructor() {
    workerScope.postMessage = (msg) => this.onmessage?.({ data: msg });
  }
  public postMessage(msg: WorkerRequest): void {
    sent.push(msg);
    workerScope.onmessage?.({ data: msg });
  }
  public terminate(): void {}
}

const store = () => useSimConfigStore.getState();
const initial = store();
const frame = () => playbackController.getFrameView();
const run = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const select = (id: Parameters<ReturnType<typeof store>['setPlatform']>[0]) =>
  act(() => store().setPlatform(id));
const slab = (end: SuspensionEnd) => playbackController.getBikeEndSlab(end)!;
const types = () => sent.map((m) => m.type);

describe('Selecting a component changes only the graphs, dials and cards', () => {
  let restoreDom: () => void;
  let root: Root;
  let container: HTMLElement;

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
    act(() => {
      store().clearBaseline();
      useSimConfigStore.setState(initial, true);
      playbackController.setMode('trailRun');
    });
    container = document.createElement('div');
    root = createRoot(container);
    act(() => root.render(<App />));
    run(100);
    sent = [];
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it('Trail Run: fork <-> fitted shock sends nothing and leaves both slabs and the pose alone', () => {
    act(() => playbackController.scrubTo(3.21));
    const before = { front: slab('front'), rear: slab('rear') };
    const bytes = {
      front: new Uint8Array(before.front.buffer.slice(0)),
      rear: new Uint8Array(before.rear.buffer.slice(0)),
    };
    const pose = structuredClone(frame().bikePose);
    expect(playbackController.getActiveSlab()).toBe(before.front);
    const forkKpis = store().kpis;

    select('floatX2');
    run(200);
    expect(playbackController.getActiveSlab()).toBe(before.rear);
    expect(playbackController.getActiveTuning()!.platformId).toBe('floatX2');
    expect(playbackController.getActiveCurves()!.stroke_mm.at(-1)).toBeCloseTo(65, 3);
    expect(playbackController.getActiveStaticSag()!.staticSag_m).toBe(store().staticSag.staticSag_m);
    expect(frame().current.stroke_m).toBe(frame().bikePose.rearStroke_m);
    expect(store().kpis).not.toEqual(forkKpis);
    expect(store().kpisContext!.platformId).toBe('floatX2');

    select('fox38');
    run(200);
    expect(store().kpis).toEqual(forkKpis);
    expect(sent).toEqual([]);
    expect(store().isComputing).toBe(false);
    expect(frame().playheadTime_s).toBe(3.21);
    expect(frame().bikePose).toEqual(pose);
    for (const end of ['front', 'rear'] as const) {
      expect(slab(end)).toBe(before[end]);
      expect(new Uint8Array(slab(end).buffer)).toEqual(bytes[end]);
    }
  });

  it('Trail Run: the other shock, a dial at either end, the rider, wheels or trail solve again', () => {
    const solves = (change: () => void) => {
      sent = [];
      act(change);
      run(100);
      expect(types()).toEqual(['PRECOMPUTE_BIKE_RUN']);
      return sent[0] as Extract<WorkerRequest, { type: 'PRECOMPUTE_BIKE_RUN' }>;
    };
    expect(solves(() => store().setPlatform('superDeluxeCoil')).setup.rear.platformId).toBe(
      'superDeluxeCoil',
    );
    // The coil stays fitted behind the fork
    sent = [];
    select('fox38');
    run(100);
    expect(sent).toEqual([]);
    expect(store().fittedShockId).toBe('superDeluxeCoil');

    const dial = solves(() => store().updateTuning({ lscClicksOut: 3 }));
    expect(dial.setup.front.lscClicksOut).toBe(3);
    expect(dial.setup.rear.platformId).toBe('superDeluxeCoil');
    const rider = solves(() => store().setRiderMass(100));
    expect([rider.setup.front.riderMass_kg, rider.setup.rear.riderMass_kg]).toEqual([100, 100]);
    const wheels = solves(() => store().setWheelSetup('mullet'));
    expect([wheels.setup.front.wheelSetup, wheels.setup.rear.wheelSetup]).toEqual([
      'mullet',
      'mullet',
    ]);
    solves(() => store().setTrailScenario('bigDrop'));
    expect(playbackController.getActiveTrailContext()).toEqual({
      trail: store().trail,
      wheelSetup: 'mullet',
    });
  });

  it('Drop Test: selecting mid-drop neither patches nor restarts it; the other shock patches it', () => {
    act(() => store().setSimulationMode('liveDrop'));
    expect(types()).toContain('START_LIVE_BIKE');
    expect(playbackController.getActiveTrailContext()).toBeNull();
    run(320);
    sent = [];
    const t_s = frame().playheadTime_s;
    const pose = structuredClone(frame().bikePose);
    const bytes = (end: SuspensionEnd) => new Uint8Array(slab(end).buffer.slice(0));
    const before = { front: bytes('front'), rear: bytes('rear') };

    select('floatX2');
    expect(frame().playheadTime_s).toBe(t_s);
    expect(frame().bikePose).toEqual(pose);
    expect(frame().current.stroke_m).toBe(pose.rearStroke_m);
    expect(bytes('front')).toEqual(before.front);
    expect(bytes('rear')).toEqual(before.rear);
    select('fox38');
    expect(frame().current.stroke_m).toBe(pose.frontStroke_m);
    run(100);
    expect(sent).toEqual([]);
    expect(frame().playheadTime_s).toBeGreaterThan(t_s);

    select('superDeluxeCoil');
    run(100);
    act(() => store().setWheelSetup('mullet'));
    run(100);
    expect(types()).toEqual(['PATCH_BIKE_PARAMS', 'PATCH_BIKE_PARAMS']);
    expect(frame().playheadTime_s).toBeGreaterThan(t_s + 0.2);
    expect(playbackController.getActiveCurves()!.hboForceAt90Pct_N.at(-1)).toBeGreaterThan(0);
  });

  it('keeps the single-end model for Live Dyno and the 1:1 bench', () => {
    act(() => store().setSimulationMode('liveDyno'));
    run(100);
    expect(types()).toContain('START_LIVE');
    expect(types()).not.toContain('START_LIVE_BIKE');
    expect(playbackController.getBikeEndSlab('front')).toBeNull();
    expect(frame().bikePose.riderHeave_m).toBe(0);

    sent = [];
    act(() => {
      store().setSimulationMode('trailRun');
      store().setViewportMode('isolated');
      store().setRigMode('directBench');
    });
    run(100);
    expect(types()).toContain('PRECOMPUTE_RUN');
    expect(store().riderKpis).toBeNull();
    expect(container.textContent).toContain('Frame · RMS');

    act(() => store().setRigMode('inFrame'));
    run(100);
    expect(playbackController.getBikeEndSlab('front')).not.toBeNull();
    expect(container.textContent).toContain('Rider · RMS');
    expect(container.textContent).toContain(`${store().riderKpis!.peakRiderAccG.toFixed(2)} g`);
  });

  it('pins both ends, and the ghost and deltas follow the selector', () => {
    act(() => store().pinBaseline());
    const fork = playbackController.getPinnedBaseline()!;
    expect(fork.tuning.platformId).toBe('fox38');
    expect(store().pinnedBaselineLabel).toContain('Fox 38');

    select('floatX2');
    const shock = playbackController.getPinnedBaseline()!;
    expect(shock.tuning.platformId).toBe('floatX2');
    expect(shock.slab.stroke_m).toEqual(slab('rear').stroke_m);
    expect(shock.slab.buffer).not.toBe(slab('rear').buffer);
    expect(frame().ghost!.stroke_m).toBeCloseTo(frame().bikePose.rearStroke_m, 9);
    expect(store().pinnedBaselineKpis).toEqual(shock.kpis);
    expect(store().pinnedBaselineLabel).toContain('Float X2');
    expect(container.textContent).not.toContain('Not comparable');
    expect(container.textContent).toContain('0g vs A');

    // The pinned bike had no coil
    select('superDeluxeCoil');
    run(100);
    expect(playbackController.getPinnedBaseline()).toBeNull();
    expect(frame().ghost).toBeNull();
    expect(container.textContent).toContain('Not comparable to A (different component)');
    select('fox38');
    expect(playbackController.getPinnedBaseline()).toBe(fork);
    expect(container.textContent).not.toContain('Not comparable');
  });

  it('keeps an unsolved error on screen when only the selection changes', () => {
    act(() => store().setWorkerError('Non-finite acceleration'));
    select('floatX2');
    run(100);
    expect(store().workerError).toBe('Non-finite acceleration');
    act(() => store().updateTuning({ lscClicksOut: 1 }));
    run(100);
    expect(store().workerError).toBeNull();
  });
});

describe('The rig draws the fitted shock behind a selected fork', () => {
  it('shows the coil with its stored dials', async () => {
    const listeners = { addEventListener() {}, removeEventListener() {} };
    const canvas = { width: 1, height: 1, style: {}, ...listeners } as unknown as HTMLCanvasElement;
    const gl = {
      render() {},
      setSize() {},
      setPixelRatio() {},
      dispose() {},
      forceContextLoss() {},
      renderLists: { dispose() {} },
      shadowMap: {},
      xr: listeners,
      domElement: canvas,
    };
    const root = createSceneRoot(canvas);
    await root.configure({
      gl: gl as never,
      frameloop: 'never',
      size: { width: 1, height: 1, top: 0, left: 0 },
    });
    const coil = getDefaultTuningForPlatform('superDeluxeCoil');
    const draw = async (passiveTuning: typeof coil) => {
      let scene!: THREE.Scene;
      await act(async () => {
        const fork = getDefaultTuningForPlatform('fox38');
        scene = root
          .render(<FullBikeEnduroRig {...fork} passiveTuning={passiveTuning} />)
          .getState().scene;
      });
      const spins: number[] = [];
      scene.getObjectByName('rear-shock-mount')!.traverse((n) => spins.push(n.rotation.y));
      return { hasCoil: !!scene.getObjectByName('helical-coil-spring'), spins };
    };
    const stock = await draw(coil);
    expect(stock.hasCoil).toBe(true);
    const tuned = await draw({ ...coil, lsrClicksOut: 1 });
    expect(tuned.spins).not.toEqual(stock.spins);
    expect((await draw(getDefaultTuningForPlatform('floatX2'))).hasCoil).toBe(false);
    await act(async () => root.unmount());
  });
});
