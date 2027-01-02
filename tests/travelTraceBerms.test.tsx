/** T-34: the travel chart marks the berm sections of the Trail Run on screen. */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TravelTraceChart } from '../src/charts/TravelTraceChart';
import { getBermSections_m } from '../src/physics/tracks/scenarios';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import { installMinimalDomShim } from './helpers/minimalDomShim';

const plots = vi.hoisted(() => ({ options: [] as any[] }));

vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;
    public bbox = { left: 0, top: 0, width: 360, height: 140 };
    public data = [[0, 8], [null, null]];
    public scales = { x: { min: 0, max: 8 }, y: { min: 0, max: 105 } };
    constructor(opts: unknown) {
      plots.options.push(opts);
    }
    public batch(fn: () => void): void {
      fn();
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

/** Run the chart's draw hook; returns the text drawn and the x extent of every filled rectangle. */
function draw() {
  const texts: string[] = [];
  const rects: [number, number][] = [];
  plots.options.at(-1).hooks.draw[0]({
    bbox: { left: 0, top: 0, width: 360, height: 140 },
    data: [
      [1, 2, 3, 4, 5, 6],
      [0, 10, 20, 10, 0, 10],
    ],
    valToPos: (v: number) => v,
    ctx: new Proxy<Record<string, unknown>>(
      {},
      {
        get: (t, k: string) =>
          k in t
            ? t[k]
            : (...args: any[]) => {
                if (k === 'fillText') texts.push(args[0]);
                if (k === 'fillRect') rects.push([args[0], args[0] + args[2]]);
              },
      },
    ),
  });
  return { texts, rects };
}

describe('TravelTraceChart berms', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useSimConfigStore.setState(useSimConfigStore.getInitialState(), true);
  });

  const mountChart = () => {
    const restoreDom = installMinimalDomShim();
    const container: any = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(<TravelTraceChart />));
    return {
      text: () => container.textContent as string,
      unmount: () => {
        act(() => root.unmount());
        restoreDom();
      },
    };
  };

  const showRun = (scenarioId: string, riderSpeed_mps: number, mode = 'trailRun') => {
    vi.spyOn(playbackController, 'getLastTrailRun').mockReturnValue({
      trail: { scenarioId, riderSpeed_mps },
    } as never);
    vi.spyOn(playbackController, 'getFrameView').mockReturnValue({
      mode,
      current: { time_s: 0, strokePct: 0 },
    } as never);
  };

  it('shades each berm at distance over the speed of the run shown', () => {
    const chart = mountChart();
    for (const speed of [5, 7.5]) {
      showRun('bermsGOuts', speed);
      const { texts, rects } = draw();
      expect(texts.filter((t) => t === 'BERM')).toHaveLength(2);
      expect(rects).toEqual(
        getBermSections_m('bermsGOuts').map(([a, b]) => [a / speed, expect.closeTo(b / speed, 6)]),
      );
    }
    chart.unmount();
  });

  it('marks nothing for other courses or in live modes', () => {
    const chart = mountChart();
    showRun('rockGarden', 7.5);
    expect(draw().texts).not.toContain('BERM');
    showRun('bermsGOuts', 7.5, 'liveDyno');
    expect(draw().texts).not.toContain('BERM');
    chart.unmount();
  });

  it('lists Berm in the legend only for a Trail Run course with berms', () => {
    const chart = mountChart();
    const show = (scenarioId: 'bermsGOuts' | 'mixedEnduro' | 'jumpLine') =>
      act(() => useSimConfigStore.getState().setTrailScenario(scenarioId));
    show('bermsGOuts');
    expect(chart.text()).toContain('Berm');
    show('jumpLine');
    expect(chart.text()).not.toContain('Berm');
    show('mixedEnduro');
    expect(chart.text()).toContain('Berm');
    act(() => useSimConfigStore.setState({ simulationMode: 'liveDyno' }));
    expect(chart.text()).not.toContain('Berm');
    chart.unmount();
  });
});
