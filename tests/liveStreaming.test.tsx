/** Regressions for ISS-040 (Live trace copies and transfers) and ISS-041 (Travel chart redraws). */

import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TravelTraceChart } from '../src/charts/TravelTraceChart';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { LiveSimulationStepper } from '../src/physics/solvers';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import { TELEMETRY_CHANNEL_NAMES } from '../src/types/contracts';
import { PhysicsRequestHandler } from '../src/worker/requestHandler';
import { type LiveTickResponse, PhysicsWorkerClient } from '../src/worker/workerClient';
import { installMinimalDomShim } from './helpers/minimalDomShim';

type Series = ArrayLike<number | null>;
const plots = vi.hoisted(() => [] as { data: Series[]; redraws: Series[][]; scales: any }[]);

vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;
    public bbox = { left: 0, top: 0, width: 500, height: 105 };
    public scales: any = { x: { min: 0, max: 8 }, y: { min: 0, max: 105 } };
    public redraws: Series[][] = [];
    constructor(
      _opts: unknown,
      public data: Series[],
    ) {
      plots.push(this);
    }
    public batch(fn: () => void): void {
      fn();
    }
    public setData(data: Series[]): void {
      this.data = data;
      this.redraws.push(data);
    }
    public setScale(key: string, range: unknown): void {
      this.scales[key] = range;
    }
    public setSize(): void {}
    public valToPos(value: number): number {
      return value; // overlay coordinates are data values
    }
    public destroy(): void {}
  }
  return { default: MockUPlot };
});

const TICK_MS = 16;
const tuning = getDefaultTuningForPlatform('fox38');
const dyno = { frequency_Hz: 3.5, amplitude_m: 0.015, midStrokeBiasFraction: 0.4 };

/** Total size of the distinct ArrayBuffers reachable from a message. */
function payloadBytes(msg: unknown): number {
  const buffers = new Set<ArrayBufferLike>();
  const walk = (v: unknown): void => {
    if (v instanceof ArrayBuffer) buffers.add(v);
    else if (ArrayBuffer.isView(v)) buffers.add(v.buffer);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(msg);
  return [...buffers].reduce((sum, b) => sum + b.byteLength, 0);
}

describe('ISS-040 live streaming cost', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sends only new samples, and curves only after a patch, without shifting the trace', () => {
    const typedArrayProto = Object.getPrototypeOf(Float32Array.prototype);
    const shift = vi.spyOn(typedArrayProto, 'copyWithin');
    const messages: any[] = [];
    const handler = new PhysicsRequestHandler((msg) => messages.push(msg));
    handler.handle({ type: 'START_LIVE', requestId: 1, mode: 'liveDyno', tuning, dyno });
    vi.advanceTimersByTime(6000); // past the 5 s window

    shift.mockClear();
    messages.length = 0;
    vi.advanceTimersByTime(1000);
    expect(messages.length).toBeGreaterThan(55);
    expect(shift).not.toHaveBeenCalled();
    // TELEMETRY_CHANNEL_NAMES.length channels x 4 bytes x 500 Hz, plus at most one tick of slack
    const total = messages.reduce((sum, m) => sum + payloadBytes(m), 0);
    expect(total).toBeLessThanOrEqual(TELEMETRY_CHANNEL_NAMES.length * 4 * (500 + 25));
    expect(messages.filter((m) => m.curves)).toEqual([]);

    messages.length = 0;
    handler.handle({ type: 'PATCH_PARAMS', tuning: { ...tuning, airPsi: tuning.airPsi + 10 } });
    vi.advanceTimersByTime(200);
    expect(messages.map((m) => !!m.curves)).toEqual(messages.map((_, i) => i === 0));
    handler.stopLive();
  });

  it('rebuilds the exact 5 s window on the receiving side, also after a drop reset', () => {
    vi.stubGlobal('Worker', undefined);
    const client = new PhysicsWorkerClient();
    let tick!: LiveTickResponse;
    client.onLiveTick((msg) => {
      tick = msg;
    });

    /** Every 500 Hz sample up to the current tick, recorded one physics step at a time. */
    const expectWindow = (dropHeight_m: number) => {
      const reference = new LiveSimulationStepper('liveDrop', tuning, { dropHeight_m });
      const samples = [{ ...reference.getLatestSample() }];
      for (let step = 1; reference.getSimTime_s() < tick.packet.timestamp_s - 1e-9; step++) {
        expect(reference.advance(0.001)).toBe(1);
        if (step % 2 === 0) samples.push({ ...reference.getLatestSample() });
      }
      const expected = samples.slice(-2500);
      const { traceSampleCount, traceSlab } = tick.packet;
      expect(traceSampleCount).toBe(expected.length);
      expect(traceSlab.sampleCount).toBe(2500);
      expect(traceSlab.duration_s).toBe(5);
      for (const name of TELEMETRY_CHANNEL_NAMES) {
        expect([...traceSlab[name].subarray(0, traceSampleCount)], name).toEqual(
          expected.map((s) => Math.fround(s[name])),
        );
      }
      expect(tick.curves).toEqual(reference.getCurves());
    };

    client.startLive('liveDrop', tuning, { dropHeight_m: 1.2 });
    expectWindow(1.2);
    vi.advanceTimersByTime(TICK_MS * 100);
    expectWindow(1.2);
    vi.advanceTimersByTime(TICK_MS * 400); // wraps the ring
    expect(tick.packet.traceSampleCount).toBe(2500);
    expectWindow(1.2);

    client.triggerDrop(0.8);
    expectWindow(0.8);
    vi.advanceTimersByTime(TICK_MS * 50);
    expectWindow(0.8);

    client.dispose();
    vi.unstubAllGlobals();
  });
});

describe('ISS-041 Travel chart in Live mode', () => {
  let restoreDom: () => void;
  let root: Root;
  let stepper: LiveSimulationStepper;
  /** Path points drawn on the overlay in the latest frame. */
  let overlayPoints: [number, number][];

  const ingest = () =>
    playbackController.ingestLiveTick({
      packet: stepper.getPacket(),
      curves: stepper.getCurves(),
      staticSag: stepper.getStaticSag(),
      tuning,
    });

  beforeEach(() => {
    restoreDom = installMinimalDomShim();
    plots.length = 0;
    useSimConfigStore.getState().setPlatform('fox38');
    playbackController.setMode('trailRun');
    playbackController.setMode('liveDyno');
    stepper = new LiveSimulationStepper('liveDyno', tuning, undefined, dyno);
    ingest();
    const container = document.createElement('div');
    root = createRoot(container);
    act(() => root.render(<TravelTraceChart />));

    const findCanvas = (node: any): any =>
      node.tagName === 'CANVAS' ? node : [...node.childNodes].map(findCanvas).find(Boolean);
    const ctx = findCanvas(container).getContext('2d');
    ctx.clearRect = () => {
      overlayPoints = [];
    };
    ctx.moveTo = ctx.lineTo = (x: number, y: number) => {
      overlayPoints.push([x, y]);
    };
  });

  afterEach(() => {
    act(() => root.unmount());
    playbackController.setMode('trailRun');
    restoreDom();
  });

  it('redraws the base trace at most 10x/s, reusing its arrays, and stays continuous', () => {
    const plot = plots[0]!;
    for (let i = 0; i < 360; i++) {
      stepper.advance(1 / 60);
      ingest();
      const { time_s } = playbackController.getFrameView().current;
      const { min, max } = plot.scales.x;
      expect(time_s).toBeGreaterThanOrEqual(min);
      expect(time_s).toBeLessThanOrEqual(max);
      // Base trace plus overlay tail reach the playhead (samples are 2 ms apart)
      const base = plot.data[0]!;
      const baseEnd_s = base[base.length - 1]!;
      if (time_s - baseEnd_s > 0.002) {
        // The playhead hairline runs from the top to the bottom of the plot box
        const xs = overlayPoints.filter(([, y]) => y > 0 && y < 105).map(([x]) => x);
        expect(Math.max(...xs)).toBeGreaterThan(time_s - 0.0021);
        expect(xs).toContain(baseEnd_s);
      }
    }
    // 6 s of streaming
    expect(plot.redraws.length).toBeGreaterThan(45);
    expect(plot.redraws.length).toBeLessThanOrEqual(61);

    for (const channel of [0, 1, 2, 3]) {
      const backing = plot.redraws.map((data) => {
        const series = data[channel]!;
        return ArrayBuffer.isView(series) ? series.buffer : series;
      });
      expect(new Set(backing).size, `channel ${channel}`).toBe(1);
    }
    expect([...(plot.data[2] as (number | null)[])].every((v) => v === null)).toBe(true);
  });

  it('redraws at once for a parameter edit while paused, and when time restarts', () => {
    const plot = plots[0]!;
    for (let i = 0; i < 30; i++) {
      stepper.advance(1 / 60);
      ingest();
    }
    plot.redraws.length = 0;
    ingest();
    expect(plot.redraws).toHaveLength(0);

    // Rider weight moves only the sag line, which the base layer draws
    stepper.patchParams({ ...tuning, riderMass_kg: tuning.riderMass_kg + 20 });
    ingest();
    expect(plot.redraws).toHaveLength(1);

    stepper = new LiveSimulationStepper('liveDyno', tuning, undefined, dyno);
    stepper.advance(1 / 60);
    ingest();
    expect(plot.data[0]!.length).toBeLessThan(20);
  });
});
