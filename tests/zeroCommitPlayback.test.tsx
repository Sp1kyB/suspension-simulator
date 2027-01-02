import { Profiler, type ProfilerOnRenderCallback, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../src/data/models';
import {
  LiveSimulationStepper,
  MAX_LIVE_DT_WALL_S,
} from '../src/physics/solvers/liveStepper';
import { runFullBikeTrailSimulation } from '../src/physics/solvers/fullBikeSolver';
import { FullBikeLiveStepper } from '../src/physics/solvers/liveStepper';
import { allocateTelemetrySlab, runTrailSimulation } from '../src/physics/solvers/quarterBikeSolver';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import type { TelemetrySampleCursor } from '../src/types/contracts';
import { DashboardLayout } from '../src/ui/DashboardLayout';
import {
  type MockCanvas2DContext,
  createStubCanvasContext,
  installMinimalDomShim,
} from './helpers/minimalDomShim';

// ============================================================================
// Lightweight uPlot Mock (hoisted by Vitest before module imports)
// ============================================================================

interface MockScaleRange {
  min: number;
  max: number;
}

vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;

    public bbox = { left: 46, top: 10, width: 360, height: 140 };
    public scales: Record<string, MockScaleRange>;
    public root: HTMLDivElement;
    public over: HTMLDivElement;
    public ctx: MockCanvas2DContext;
    public data: unknown;

    constructor(
      opts: {
        width?: number;
        height?: number;
        scales?: Record<string, { min?: number; max?: number }>;
      },
      data: unknown,
      targ?: HTMLElement,
    ) {
      this.data = data;
      this.scales = {
        x: {
          min: opts.scales?.x?.min ?? 0,
          max: opts.scales?.x?.max ?? 1,
        },
        y: {
          min: opts.scales?.y?.min ?? 0,
          max: opts.scales?.y?.max ?? 1,
        },
      };
      this.ctx = createStubCanvasContext();
      this.root = document.createElement('div');
      this.over = document.createElement('div');
      this.root.appendChild(this.over);
      if (targ) {
        targ.appendChild(this.root);
      }
    }

    public setData(data: unknown, _resetScales?: boolean): void {
      this.data = data;
    }

    public setSize(size: { width: number; height: number }): void {
      this.bbox = {
        left: 46,
        top: 10,
        width: Math.max(10, size.width - 58),
        height: Math.max(10, size.height - 36),
      };
    }

    public setScale(key: string, limits: { min: number; max: number }): void {
      this.scales[key] = { min: limits.min, max: limits.max };
    }

    public valToPos(val: number, scaleKey: string, toCanvasPixels = false): number {
      const scale = this.scales[scaleKey] ?? { min: 0, max: 1 };
      const span = scale.max - scale.min || 1;
      const frac = (val - scale.min) / span;
      if (scaleKey === 'x') {
        const cssPos = frac * this.bbox.width;
        return toCanvasPixels ? this.bbox.left + cssPos : cssPos;
      }
      const cssPos = (1 - frac) * this.bbox.height;
      return toCanvasPixels ? this.bbox.top + cssPos : cssPos;
    }

    public posToVal(pos: number, scaleKey: string): number {
      const scale = this.scales[scaleKey] ?? { min: 0, max: 1 };
      const span = scale.max - scale.min;
      if (scaleKey === 'x') {
        return scale.min + (pos / (this.bbox.width || 1)) * span;
      }
      return scale.max - (pos / (this.bbox.height || 1)) * span;
    }

    public redraw(_rebuildPaths?: boolean, _recalcAxes?: boolean): void {}

    public batch(fn: () => void): void {
      fn();
    }

    public destroy(): void {
      if (this.root.parentNode) {
        this.root.parentNode.removeChild(this.root);
      }
    }
  }

  return { default: MockUPlot };
});


// ============================================================================
// Telemetry Sanity Helper
// ============================================================================

function assertCursorFinite(c: Readonly<TelemetrySampleCursor>): void {
  expect(Number.isFinite(c.time_s)).toBe(true);
  expect(Number.isFinite(c.stroke_m)).toBe(true);
  expect(Number.isFinite(c.strokePct)).toBe(true);
  expect(Number.isFinite(c.shaftVel_mps)).toBe(true);
  expect(Number.isFinite(c.wheelTravel_m)).toBe(true);
  expect(Number.isFinite(c.terrainZ_m)).toBe(true);
  expect(Number.isFinite(c.sprungZ_m)).toBe(true);
  expect(Number.isFinite(c.unsprungZ_m)).toBe(true);
  expect(Number.isFinite(c.sprungAccG)).toBe(true);
  expect(Number.isFinite(c.springForce_N)).toBe(true);
  expect(Number.isFinite(c.dampingForce_N)).toBe(true);
  expect(Number.isFinite(c.hboForce_N)).toBe(true);
  expect(Number.isFinite(c.tyreForce_N)).toBe(true);
  expect(Number.isFinite(c.rockerAngle_rad)).toBe(true);
  expect(Number.isFinite(c.wheelOmega_radps)).toBe(true);
  expect(Number.isFinite(c.tyreSlipRatio)).toBe(true);
}

// ============================================================================
// Verification Gate 2 Test Suite
// ============================================================================

describe('Verification Gate 2: Zero-Commit React <Profiler> & Tab-Switch dt_wall Resilience', () => {
  let restoreDom: (() => void) | null = null;
  let activeRoot: Root | null = null;
  let activeContainer: HTMLDivElement | null = null;

  beforeAll(() => {
    restoreDom = installMinimalDomShim();
  });

  afterAll(() => {
    if (activeRoot) {
      act(() => {
        activeRoot?.unmount();
      });
      activeRoot = null;
    }
    if (activeContainer?.parentNode) {
      activeContainer.parentNode.removeChild(activeContainer);
      activeContainer = null;
    }
    restoreDom?.();
    restoreDom = null;
  });

  beforeEach(() => {
    if (activeRoot) {
      act(() => {
        activeRoot?.unmount();
      });
      activeRoot = null;
    }
    if (activeContainer?.parentNode) {
      activeContainer.parentNode.removeChild(activeContainer);
      activeContainer = null;
    }

    const store = useSimConfigStore.getState();
    store.clearBaseline();
    store.setSimulationMode('trailRun');
    store.setViewportMode('fullBike');
    store.setPlatform('fox38');
    store.setWheelSetup('29er');
    store.resetPlatformDefaults();
    store.setTrailScenario('mixedEnduro');
    store.setRiderSpeed(TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps);

    playbackController.setMode('trailRun');
    playbackController.setPlaybackRate(1.0);
    playbackController.setLoop(true);
    playbackController.play();
  });

  function mountDashboard(onRender: ProfilerOnRenderCallback): void {
    activeContainer = document.createElement('div');
    document.body.appendChild(activeContainer);
    activeRoot = createRoot(activeContainer);
    act(() => {
      activeRoot!.render(
        <Profiler id="dashboard" onRender={onRender}>
          <DashboardLayout />
        </Profiler>,
      );
    });
  }

  it('1. Trail Run 300-frame 60 fps playback produces 0 React commits and finite telemetry', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const trailConfig = {
      scenarioId: 'mixedEnduro' as const,
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    };

    const result = runTrailSimulation(tuning, trailConfig);
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning,
      trail: trailConfig,
      kpis: result.kpis,
    });
    playbackController.scrubTo(0);

    useSimConfigStore.getState().setRunResult({
      staticSag: result.staticSag,
      kpis: result.kpis,
      computeTime_ms: result.computeTime_ms,
    });

    let commitCount = 0;
    const onRender: ProfilerOnRenderCallback = () => {
      commitCount += 1;
    };

    mountDashboard(onRender);
    act(() => {
      useSimConfigStore.getState().pinBaseline();
    });

    // Initial mount + baseline pin committed; reset counter before 60 fps loop
    expect(commitCount).toBeGreaterThan(0);
    commitCount = 0;

    act(() => {
      for (let frame = 0; frame < 300; frame++) {
        playbackController.tick(1 / 60);
      }
    });

    const view = playbackController.getFrameView();
    expect(commitCount).toBe(0);
    expect(view.playheadTime_s).toBeCloseTo(5.0, 2);
    assertCursorFinite(view.current);
    expect(view.ghost).not.toBeNull();
    if (view.ghost) {
      assertCursorFinite(view.ghost);
    }
  });

  it('2. Live Dyno Shaker 300-frame 60 fps streaming produces 0 React commits and active stroke oscillation', () => {
    let commitCount = 0;
    const onRender: ProfilerOnRenderCallback = () => {
      commitCount += 1;
    };

    const store = useSimConfigStore.getState();
    store.setSimulationMode('liveDyno');
    const liveTuning = useSimConfigStore.getState().tuning;
    const dynoConfig = useSimConfigStore.getState().liveDyno;

    const stepper = new LiveSimulationStepper(
      'liveDyno',
      liveTuning,
      useSimConfigStore.getState().liveDrop,
      dynoConfig,
    );

    // Seed initial live packet before mounting
    playbackController.ingestLiveTick({
      packet: stepper.getPacket(),
      curves: stepper.getCurves(),
      staticSag: stepper.getStaticSag(),
      tuning: liveTuning,
    });

    mountDashboard(onRender);

    // Flush initial render and reset commit counter
    expect(commitCount).toBeGreaterThan(0);
    commitCount = 0;

    let minStroke_m = Number.POSITIVE_INFINITY;
    let maxStroke_m = Number.NEGATIVE_INFINITY;

    act(() => {
      for (let frame = 0; frame < 300; frame++) {
        stepper.advance(1 / 60);
        playbackController.ingestLiveTick({
          packet: stepper.getPacket(),
          curves: stepper.getCurves(),
          staticSag: stepper.getStaticSag(),
          tuning: liveTuning,
        });
        playbackController.tick(1 / 60);

        const current = playbackController.getFrameView().current;
        if (current.stroke_m < minStroke_m) minStroke_m = current.stroke_m;
        if (current.stroke_m > maxStroke_m) maxStroke_m = current.stroke_m;
      }
    });

    expect(commitCount).toBe(0);
    assertCursorFinite(playbackController.getFrameView().current);
    expect(maxStroke_m).toBeGreaterThan(minStroke_m);
    expect(maxStroke_m - minStroke_m).toBeGreaterThan(0.01);
  });

  it('3. Background tab-switch 5,000 ms & 10,000 ms dt_wall spikes clamp strictly to 50 ms', () => {
    const fox38Tuning = getDefaultTuningForPlatform('fox38');
    const maxStroke_m = SUSPENSION_MODELS.fox38.maxStroke_m;

    // 3a. Live Drop mode
    const dropStepper = new LiveSimulationStepper('liveDrop', fox38Tuning, { dropHeight_m: 1.2 });
    const dropTicks5s = dropStepper.advance(5.0);
    expect(dropTicks5s).toBe(50);
    expect(dropStepper.getSimTime_s()).toBeCloseTo(MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dropStepper.getLatestSample());
    expect(dropStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(-0.005);
    expect(dropStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    const dropTicks10s = dropStepper.advance(10.0);
    expect(dropTicks10s).toBe(50);
    expect(dropStepper.getSimTime_s()).toBeCloseTo(2 * MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dropStepper.getLatestSample());
    expect(dropStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(-0.005);
    expect(dropStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    // 3b. Live Dyno mode
    const dynoTuning = { ...fox38Tuning, rigMode: 'directBench' as const };
    const dynoStepper = new LiveSimulationStepper('liveDyno', dynoTuning);
    const dynoTicks5s = dynoStepper.advance(5.0);
    expect(dynoTicks5s).toBe(50);
    expect(dynoStepper.getSimTime_s()).toBeCloseTo(MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dynoStepper.getLatestSample());
    expect(dynoStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(0);
    expect(dynoStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    const dynoTicks10s = dynoStepper.advance(10.0);
    expect(dynoTicks10s).toBe(50);
    expect(dynoStepper.getSimTime_s()).toBeCloseTo(2 * MAX_LIVE_DT_WALL_S, 6);
    assertCursorFinite(dynoStepper.getLatestSample());
    expect(dynoStepper.getLatestSample().stroke_m).toBeGreaterThanOrEqual(0);
    expect(dynoStepper.getLatestSample().stroke_m).toBeLessThanOrEqual(maxStroke_m);

    // 3c. PlaybackController.tick(5.0) during Trail Run
    const result = runTrailSimulation(fox38Tuning, {
      scenarioId: 'mixedEnduro',
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    });
    playbackController.setMode('trailRun');
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning: fox38Tuning,
      trail: useSimConfigStore.getState().trail,
      kpis: result.kpis,
    });
    playbackController.setPlaybackRate(0.5);
    playbackController.play();
    playbackController.scrubTo(2.0);

    const before_s = playbackController.getFrameView().playheadTime_s;
    playbackController.tick(5.0);
    const after_s = playbackController.getFrameView().playheadTime_s;
    const rate = playbackController.getTransportSnapshot().playbackRate;
    const duration_s = result.slab.duration_s;

    const delta_s =
      after_s >= before_s ? after_s - before_s : duration_s - before_s + after_s;
    expect(delta_s).toBeLessThanOrEqual(0.05 * rate + 1e-9);
    expect(delta_s).toBeCloseTo(0.05 * rate, 6);
  });

  it('4. Isolated <-> Full Bike mode switch preserves pinned A/B ghost baseline and playhead time', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const result = runTrailSimulation(tuning, {
      scenarioId: 'mixedEnduro',
      riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
    });

    playbackController.setMode('trailRun');
    playbackController.ingestTrailRun({
      slab: result.slab,
      curves: result.curves,
      staticSag: result.staticSag,
      tuning,
      trail: useSimConfigStore.getState().trail,
      kpis: result.kpis,
    });
    playbackController.pause();
    playbackController.scrubTo(3.42);

    useSimConfigStore.getState().setRunResult({
      staticSag: result.staticSag,
      kpis: result.kpis,
      computeTime_ms: result.computeTime_ms,
    });

    mountDashboard(() => {});

    act(() => {
      useSimConfigStore.getState().pinBaseline();
    });

    const playheadBefore = playbackController.getFrameView().playheadTime_s;
    const baselineBefore = playbackController.getPinnedBaseline();
    expect(baselineBefore).not.toBeNull();
    const labelBefore = baselineBefore!.label;
    const springSampleBefore = baselineBefore!.curves.dynamicSpringForce_N[64];
    const damperSampleBefore = baselineBefore!.curves.damperForce_N[64];

    act(() => {
      useSimConfigStore.getState().setViewportMode('isolated');
    });
    expect(useSimConfigStore.getState().viewportMode).toBe('isolated');
    expect(playbackController.getPinnedBaseline()).not.toBeNull();
    expect(playbackController.getFrameView().playheadTime_s).toBe(playheadBefore);

    act(() => {
      useSimConfigStore.getState().setViewportMode('fullBike');
    });
    expect(useSimConfigStore.getState().viewportMode).toBe('fullBike');

    const baselineAfter = playbackController.getPinnedBaseline();
    expect(baselineAfter).not.toBeNull();
    expect(baselineAfter!.label).toBe(labelBefore);
    expect(baselineAfter!.curves.dynamicSpringForce_N[64]).toBe(springSampleBefore);
    expect(baselineAfter!.curves.damperForce_N[64]).toBe(damperSampleBefore);
    expect(playbackController.getFrameView().playheadTime_s).toBe(playheadBefore);
  });

  it.each(['rockGarden', 'slopedDrop', 'jumpLine'] as const)(
    '5a. Full-bike playback of %s produces 0 React commits (T-09)',
    (scenarioId) => {
      const setup = {
        front: getDefaultTuningForPlatform('fox38'),
        rear: getDefaultTuningForPlatform('floatX2'),
      };
      useSimConfigStore.getState().setTrailScenario(scenarioId);
      const { trail } = useSimConfigStore.getState();
      expect(trail.scenarioId).toBe(scenarioId);
      playbackController.ingestBikeRun({ ...runFullBikeTrailSimulation(setup, trail), setup, trail });
      playbackController.scrubTo(0);
      let commitCount = 0;
      mountDashboard(() => {
        commitCount += 1;
      });
      commitCount = 0;
      act(() => {
        for (let frame = 0; frame < 450; frame++) playbackController.tick(1 / 60);
      });
      expect(commitCount).toBe(0);
      expect(playbackController.getFrameView().playheadTime_s).toBeCloseTo(7.5, 2);
      assertCursorFinite(playbackController.getFrameView().current);
    },
  );

  it('5. Full-bike playback and full-bike drop streaming produce 0 React commits', () => {
    const setup = {
      front: getDefaultTuningForPlatform('fox38'),
      rear: getDefaultTuningForPlatform('floatX2'),
    };
    const { trail } = useSimConfigStore.getState();
    playbackController.ingestBikeRun({ ...runFullBikeTrailSimulation(setup, trail), setup, trail });
    playbackController.scrubTo(0);
    let commitCount = 0;
    mountDashboard(() => {
      commitCount += 1;
    });
    act(() => useSimConfigStore.getState().pinBaseline());

    commitCount = 0;
    act(() => {
      for (let frame = 0; frame < 300; frame++) playbackController.tick(1 / 60);
    });
    expect(commitCount).toBe(0);
    expect(playbackController.getFrameView().playheadTime_s).toBeCloseTo(5.0, 2);

    act(() => useSimConfigStore.getState().setSimulationMode('liveDrop'));
    const stepper = new FullBikeLiveStepper(setup, { dropHeight_m: 1.2 });
    commitCount = 0;
    act(() => {
      for (let frame = 0; frame < 300; frame++) {
        stepper.advance(1 / 60);
        const end = (id: 'front' | 'rear') => ({
          packet: stepper.getPacket(id),
          curves: stepper.getCurves(id),
          staticSag: stepper.getStaticSag(id),
        });
        playbackController.ingestBikeLiveTick({
          ends: { front: end('front'), rear: end('rear') },
          chassis: stepper.getChassisSample(),
          setup,
        });
        playbackController.tick(1 / 60);
      }
    });
    expect(commitCount).toBe(0);
    assertCursorFinite(playbackController.getFrameView().current);
  });

  it('6. Playback preserves and interpolates wheelOmega_radps and tyreSlipRatio (1-sample and multi-sample slabs)', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const { trail } = useSimConfigStore.getState();
    const baseRun = runTrailSimulation(tuning, trail);

    const oneSample = allocateTelemetrySlab(1, 500, 0);
    oneSample.time_s[0] = 0;
    oneSample.wheelOmega_radps[0] = 20;
    oneSample.tyreSlipRatio[0] = 0.5;
    playbackController.ingestTrailRun({ ...baseRun, slab: oneSample, tuning, trail });
    playbackController.scrubTo(0);
    expect(playbackController.getFrameView().current.wheelOmega_radps).toBeCloseTo(20, 5);
    expect(playbackController.getFrameView().current.tyreSlipRatio).toBeCloseTo(0.5, 5);

    const twoSamples = allocateTelemetrySlab(2, 500, 0.002);
    twoSamples.time_s[0] = 0;
    twoSamples.time_s[1] = 0.002;
    twoSamples.wheelOmega_radps[0] = 20;
    twoSamples.wheelOmega_radps[1] = 40;
    twoSamples.tyreSlipRatio[0] = 0.2;
    twoSamples.tyreSlipRatio[1] = 0.6;
    playbackController.ingestTrailRun({ ...baseRun, slab: twoSamples, tuning, trail });
    playbackController.scrubTo(0.001);
    expect(playbackController.getFrameView().current.wheelOmega_radps).toBeCloseTo(30, 5);
    expect(playbackController.getFrameView().current.tyreSlipRatio).toBeCloseTo(0.4, 5);
  });
});
