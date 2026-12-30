/** Regressions for ISS-033, ISS-034, ISS-035, ISS-043 and ISS-044. */

// @ts-expect-error -- the project ships no Node typings; vitest itself runs on Node
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpringCurveChart } from '../src/charts/SpringCurveChart';
import { TRAIL_SCENARIOS } from '../src/data/models';
import { SimViewportCanvas } from '../src/scene/SimViewportCanvas';
import { LiveSimulationStepper, runTrailSimulation } from '../src/physics/solvers';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import type { RunKpiSummary } from '../src/types/contracts';
import { DashboardLayout } from '../src/ui/DashboardLayout';
import { KpiTelemetryStrip } from '../src/ui/KpiTelemetryStrip';
import { installMinimalDomShim } from './helpers/minimalDomShim';

// A viewport that cannot start, as when WebGL is unavailable
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Canvas: () => {
    throw new Error('Error creating WebGL context');
  },
}));

/** Text drawn by the chart's own draw hooks. */
const drawnText = vi.hoisted(() => [] as string[]);

// Draws once per commit, so a test sees exactly when a chart repaints its static layers
vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;
    public bbox = { left: 0, top: 0, width: 360, height: 140 };
    public ctx = new Proxy<Record<string, unknown>>(
      { fillText: (text: string) => drawnText.push(text) },
      { get: (target, key: string) => (key in target ? target[key] : () => {}) },
    );
    public scales = { x: { min: 0, max: 1 }, y: { min: 0, max: 1 } };
    constructor(
      private readonly opts: { hooks?: { draw?: ((u: unknown) => void)[] } },
      _data: unknown,
    ) {}
    public batch(fn: () => void): void {
      fn();
      this.opts.hooks?.draw?.forEach((hook) => hook(this));
    }
    public setData(): void {}
    public setScale(): void {}
    public setSize(): void {}
    public valToPos(value: number): number {
      return value;
    }
    public destroy(): void {}
  }
  return { default: MockUPlot };
});

const store = () => useSimConfigStore.getState();

function findAll(node: any, match: (el: any) => boolean, out: any[] = []): any[] {
  if (node.nodeType === 1 && match(node)) out.push(node);
  for (const child of node.childNodes) findAll(child, match, out);
  return out;
}

let restoreDom: () => void;
let container: any;
let root: Root;

const render = (ui: React.ReactElement) => act(() => root.render(ui));

function completeTrailRun(): void {
  const { tuning, trail } = store();
  const run = runTrailSimulation(tuning, trail);
  act(() => {
    playbackController.ingestTrailRun({ ...run, tuning, trail });
    store().setRunResult({
      ...run,
      context: { ...trail, platformId: tuning.platformId, rigMode: tuning.rigMode },
    });
  });
}

function liveTick(): void {
  const { tuning, liveDrop, liveDyno } = store();
  const stepper = new LiveSimulationStepper('liveDrop', tuning, liveDrop, liveDyno);
  stepper.advance(1 / 60);
  act(() =>
    playbackController.ingestLiveTick({
      packet: stepper.getPacket(),
      curves: stepper.getCurves(),
      staticSag: stepper.getStaticSag(),
      tuning,
    }),
  );
}

beforeAll(() => {
  restoreDom = installMinimalDomShim();
});

afterAll(() => {
  restoreDom();
});

beforeEach(() => {
  act(() => {
    store().setSimulationMode('trailRun');
    store().setPlatform('fox38');
    store().setViewportMode('fullBike');
    store().setTrailScenario('mixedEnduro');
    store().setRiderSpeed(TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps);
    store().setRiderMass(80);
    store().clearBaseline();
  });
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe('ISS-033 ghost dot outside Trail Run', () => {
  it('drops the ghost in Live mode and restores it in Trail Run', () => {
    completeTrailRun();
    act(() => store().pinBaseline());
    act(() => playbackController.tick(1 / 60));
    expect(playbackController.getFrameView().ghost).not.toBeNull();

    act(() => store().setSimulationMode('liveDrop'));
    expect(playbackController.getFrameView().ghost).toBeNull();
    liveTick();
    expect(playbackController.getFrameView().ghost).toBeNull();

    act(() => store().setSimulationMode('trailRun'));
    expect(playbackController.getFrameView().ghost).not.toBeNull();
  });
});

describe('ISS-034 delta polarity', () => {
  /** Tone of each KPI card's delta when the run on screen differs from Baseline A by `patch`. */
  function tones(
    base: Partial<RunKpiSummary>,
    now: Partial<RunKpiSummary> & { staticSagPct: number },
  ): (string | undefined)[] {
    completeTrailRun();
    act(() => store().pinBaseline());
    act(() => {
      const kpis = { ...store().kpis!, ...base };
      useSimConfigStore.setState({
        pinnedBaselineKpis: kpis,
        kpis: { ...kpis, ...now },
        staticSag: { ...store().staticSag, staticSagPct: now.staticSagPct },
      });
    });
    render(<KpiTelemetryStrip />);
    return findAll(container, (el) => el.className === 'kpi-card').map(
      (card) =>
        findAll(card, (el) => el.className.startsWith('kpi-delta'))[0]?.className.split('--')[1],
    );
  }

  const base = {
    staticSagPct: 29.7,
    peakTravelPct: 80,
    bottomOutCount: 1,
    packingDriftPct: 2,
    peakChassisAccG: 3,
  };

  it('penalises leaving the sag band, leaving zero packing, and never ranks travel', () => {
    act(() => store().setPlatform('floatX2'));
    expect(
      tones(base, {
        staticSagPct: 18,
        peakTravelPct: 70,
        bottomOutCount: 0,
        packingDriftPct: -6,
        peakChassisAccG: 4,
      }),
    ).toEqual(['bad', 'neutral', 'good', 'bad', 'bad']);
  });

  it('rewards moving toward the band centre and toward zero packing from either side', () => {
    act(() => store().setPlatform('floatX2'));
    expect(
      tones(
        { ...base, staticSagPct: 24, packingDriftPct: -6 },
        { staticSagPct: 29, packingDriftPct: 2 },
      ),
    ).toEqual(['good', 'neutral', 'neutral', 'good', 'neutral']);
  });

  it('uses the fork band for the fork', () => {
    expect(tones({ ...base, staticSagPct: 25 }, { staticSagPct: 19 })[0]).toBe('good');
  });
});

describe('ISS-035 Live sag line', () => {
  it('redraws when rider weight moves sag but leaves the spring curve unchanged', () => {
    act(() => {
      store().setPlatform('superDeluxeCoil');
      store().setSimulationMode('liveDrop');
    });
    liveTick();
    render(<SpringCurveChart />);
    const sagLabel = () => `SAG ${(store().staticSag.staticSag_m * 1000).toFixed(1)}mm`;
    expect(drawnText.filter((t) => t.startsWith('SAG')).at(-1)).toBe(sagLabel());
    const before = sagLabel();
    const forces = [...playbackController.getActiveCurves()!.dynamicSpringForce_N];

    act(() => store().setRiderMass(100));
    liveTick();
    expect([...playbackController.getActiveCurves()!.dynamicSpringForce_N]).toEqual(forces);
    expect(sagLabel()).not.toBe(before);
    expect(drawnText.filter((t) => t.startsWith('SAG')).at(-1)).toBe(sagLabel());

    // Unchanged ticks must not repaint the static layers
    drawnText.length = 0;
    liveTick();
    expect(drawnText).toEqual([]);
  });
});

describe('ISS-043 failed 3D viewport', () => {
  it('shows a fallback and keeps the playback clock running', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const cancel = vi.fn(() => {
      frames = [];
    });
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const step = (now_ms: number) => act(() => frames.splice(0).forEach((cb) => cb(now_ms)));

    completeTrailRun();
    act(() => {
      playbackController.play();
      playbackController.scrubTo(0);
    });
    render(<SimViewportCanvas />);
    expect(container.textContent).toContain('3D view unavailable');

    for (let i = 0; i <= 30; i++) step(1000 + i * 20);
    expect(playbackController.getFrameView().playheadTime_s).toBeCloseTo(0.6, 6);

    render(<></>);
    expect(cancel).toHaveBeenCalled();
    vi.unstubAllGlobals();
    // unstubbing removes the shim's own globals too, so reinstall it
    restoreDom();
    restoreDom = installMinimalDomShim();
  });
});

describe('ISS-044 control semantics', () => {
  const isControl = (el: any) => el.tagName === 'INPUT' || el.tagName === 'SELECT';
  const isToggle = (el: any) =>
    el.tagName === 'BUTTON' &&
    /(^| )(chip-btn|segmented__btn)( |$)/.test(el.className) &&
    el.getAttribute('role') !== 'tab';

  function audit(): void {
    const controls = findAll(container, isControl);
    expect(controls.length).toBeGreaterThan(0);
    for (const el of controls) {
      expect(el.getAttribute('aria-label'), `${el.tagName} ${el.className}`).toBeTruthy();
    }
    for (const el of findAll(container, isToggle)) {
      const active = /--active/.test(el.className);
      expect(el.getAttribute('aria-pressed'), el.textContent).toBe(String(active));
    }
  }

  it('labels every field and exposes the state of every toggle', () => {
    render(<DashboardLayout />);
    for (const platform of ['fox38', 'floatX2', 'superDeluxeCoil'] as const) {
      for (const mode of ['trailRun', 'liveDrop', 'liveDyno'] as const) {
        act(() => {
          store().setSimulationMode(mode);
          store().setPlatform(platform);
          store().setViewportMode(mode === 'liveDrop' ? 'isolated' : 'fullBike');
        });
        audit();
      }
    }
  });

  it('keeps a visible keyboard focus ring', () => {
    const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/outline:\s*(none|0)\b/);
    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*2px solid/);
  });
});
