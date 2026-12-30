/**
 * ISS-001 regression: charts must survive platform switches with the REAL uPlot (no mock).
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type uPlotType from 'uplot';
import { installMinimalDomShim } from './helpers/minimalDomShim';

const plots = vi.hoisted(() => [] as uPlotType[]);

// Pass-through wrapper: real uPlot behaviour, instances recorded for inspection.
vi.mock('uplot', async (importOriginal) => {
  const Real = (await importOriginal<{ default: typeof uPlotType }>()).default;
  class RecordingUPlot extends (Real as unknown as new (...args: unknown[]) => object) {
    constructor(...args: unknown[]) {
      super(...args);
      plots.push(this as unknown as uPlotType);
    }
  }
  return { default: Object.assign(RecordingUPlot, { pxRatio: 1 }) };
});

/** Canvas 2D stub accepting every call uPlot makes. */
function anyContext(): unknown {
  return new Proxy<Record<string, unknown>>(
    { measureText: (t: string) => ({ width: t.length * 6 }) },
    { get: (target, key: string) => (key in target ? target[key] : () => {}) },
  );
}

describe('ISS-001 — uPlot charts survive platform switches', () => {
  let restore: () => void;

  beforeAll(() => {
    restore = installMinimalDomShim();
    const win = globalThis.window as unknown as Record<string, unknown>;
    win.matchMedia = () => ({ addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('matchMedia', win.matchMedia);
    vi.stubGlobal(
      'Path2D',
      class {
        moveTo() {}
        lineTo() {}
        rect() {}
        arc() {}
        closePath() {}
        addPath() {}
        bezierCurveTo() {}
      },
    );
    const canvasProto = (globalThis.HTMLCanvasElement as unknown as { prototype: object }).prototype;
    Object.assign(canvasProto, { getContext: anyContext });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    restore();
  });

  it('keeps locked scales after Fox 38 -> Float X2 -> Coil -> Fox 38', async () => {
    const { SpringCurveChart, DamperDynoChart } = await import('../src/charts');
    const { CHART_DOMAINS } = await import('../src/charts/uPlotTheme');
    const { useSimConfigStore } = await import('../src/store/useSimConfigStore');
    const { playbackController } = await import('../src/telemetry/playbackController');
    const { runTrailSimulation } = await import('../src/physics/solvers/quarterBikeSolver');

    const { tuning, trail } = useSimConfigStore.getState();
    const run = runTrailSimulation(tuning, trail);
    playbackController.ingestTrailRun({ ...run, tuning, trail });

    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(
        <>
          <SpringCurveChart />
          <DamperDynoChart />
        </>,
      );
    });

    for (const id of ['floatX2', 'superDeluxeCoil', 'fox38'] as const) {
      plots.length = 0;
      await act(async () => {
        useSimConfigStore.getState().setPlatform(id);
      });
      await act(async () => {}); // flush uPlot's commit microtask

      expect(plots).toHaveLength(2);
      const domain = CHART_DOMAINS[id];
      const [spring, damper] = plots as [uPlotType, uPlotType];
      expect([spring.scales.x!.min, spring.scales.x!.max]).toEqual([0, domain.strokeMax_mm]);
      expect([spring.scales.y!.min, spring.scales.y!.max]).toEqual([...domain.springY]);
      expect([damper.scales.x!.min, damper.scales.x!.max]).toEqual([...domain.velX]);
      expect([damper.scales.y!.min, damper.scales.y!.max]).toEqual([...domain.damperY]);
    }

    await act(async () => {
      root.unmount();
    });
  });
});
