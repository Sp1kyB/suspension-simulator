import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TRAIL_SCENARIOS } from '../src/data/models';
import { LB_PER_KG } from '../src/physics/constants/oemSpecs';
import { LiveSimulationStepper, runTrailSimulation } from '../src/physics/solvers';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';
import { KpiTelemetryStrip } from '../src/ui/KpiTelemetryStrip';
import { TopControlBar } from '../src/ui/TopControlBar';
import { TuningSidebar } from '../src/ui/TuningSidebar';
import { TransportAndLiveBar } from '../src/ui/TransportAndLiveBar';
import { installMinimalDomShim } from './helpers/minimalDomShim';

const store = () => useSimConfigStore.getState();

/** The DOM shim does not bubble events, so call the handlers React bound to a node. */
function props(node: any): any {
  return node[Object.keys(node).find((k) => k.startsWith('__reactProps$'))!];
}

function findAll(node: any, match: (el: any) => boolean, out: any[] = []): any[] {
  if (node.nodeType === 1 && match(node)) out.push(node);
  for (const child of node.childNodes) findAll(child, match, out);
  return out;
}

describe('Audit UI regressions', () => {
  let restoreDom: () => void;
  let container: any;
  let root: Root;

  const one = (match: (el: any) => boolean) => findAll(container, match)[0];
  const byClass = (cls: string) => one((el) => el.className.split(' ').includes(cls));
  const byLabel = (label: string) => one((el) => el.getAttribute('aria-label') === label);
  const render = (ui: React.ReactElement) => act(() => root.render(ui));

  /** Solve the current dials and publish them the way App does. */
  function completeTrailRun(): void {
    const { tuning, trail } = store();
    const run = runTrailSimulation(tuning, trail);
    act(() => {
      playbackController.ingestTrailRun({ ...run, tuning, trail });
      store().setRunResult({ ...run, context: { ...trail, platformId: tuning.platformId, rigMode: tuning.rigMode } });
    });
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
      store().setTrailScenario('mixedEnduro');
      store().setRiderSpeed(TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps);
      store().setWeightUnit('kg');
      store().setRiderMass(80);
      store().clearBaseline();
    });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  describe('ISS-020 rider weight entry', () => {
    const input = () => byLabel('Rider Weight');
    const type = (value: string) =>
      act(() =>
        props(input()).onChange({ target: { value }, nativeEvent: { inputType: 'insertText' } }),
      );

    it('G-2.5c: shows the climb switch on the RC2T coil only and stores the chosen mode', () => {
    store().setPlatform('floatX2');
    render(<TuningSidebar />);
    expect(byLabel('Climb Switch')).toBeUndefined();
    act(() => store().setPlatform('superDeluxeCoil'));
    const chips = () => findAll(byLabel('Climb Switch'), (el) => el.className.includes('chip-btn'));
    const pressed = () => chips().map((c) => String(props(c)['aria-pressed']));
    expect(pressed()).toEqual(['true', 'false']);
    act(() => props(chips()[1]).onClick());
    expect(store().tuning.climbSwitch).toBe('threshold');
    expect(pressed()).toEqual(['false', 'true']);
  });

  it('keeps the draft while typing and commits on blur or Enter', () => {
      render(<TopControlBar />);
      type('9');
      expect(props(input()).value).toBe('9');
      expect(store().tuning.riderMass_kg).toBe(80);
      type('90');
      act(() => props(input()).onBlur());
      expect(store().tuning.riderMass_kg).toBe(90);
      expect(props(input()).value).toBe('90.0');

      type('300');
      act(() => props(input()).onKeyDown({ key: 'Enter' }));
      expect(store().tuning.riderMass_kg).toBe(120);
    });

    it('commits stepper changes at once, converts pounds, and reverts an empty field', () => {
      render(<TopControlBar />);
      act(() => props(input()).onChange({ target: { value: '80.5' }, nativeEvent: {} }));
      expect(store().tuning.riderMass_kg).toBe(80.5);

      act(() => store().setWeightUnit('lb'));
      type('2');
      expect(store().tuning.riderMass_kg).toBe(80.5);
      type('200');
      act(() => props(input()).onBlur());
      expect(store().tuning.riderMass_kg).toBeCloseTo(200 / LB_PER_KG, 9);

      type('');
      act(() => props(input()).onBlur());
      expect(store().tuning.riderMass_kg).toBeCloseTo(200 / LB_PER_KG, 9);
      expect(props(input()).value).toBe('200');
    });
  });

  describe('ISS-021 Baseline A snapshot', () => {
    function streamLiveDrop(): void {
      act(() => store().setSimulationMode('liveDrop'));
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

    it('cannot pin in Live mode', () => {
      completeTrailRun();
      streamLiveDrop();
      render(<TopControlBar />);
      act(() => store().pinBaseline());
      expect(playbackController.getPinnedBaseline()).toBeNull();
      expect(store().pinnedBaselineKpis).toBeNull();
      const pin = one((el) => el.tagName === 'BUTTON' && el.textContent === 'Pin A');
      expect(props(pin).disabled).toBe(true);
    });

    it('pins the Trail trace and KPIs together before the post-Live solve lands', () => {
      completeTrailRun();
      const trailSlab = playbackController.getActiveSlab()!;
      const trailKpis = store().kpis!;
      streamLiveDrop();
      act(() => store().setSimulationMode('trailRun'));
      act(() => store().pinBaseline());

      const pinned = playbackController.getPinnedBaseline()!;
      expect(pinned.slab.sampleCount).toBe(trailSlab.sampleCount);
      expect(pinned.slab.stroke_m).toEqual(trailSlab.stroke_m);
      expect(pinned.kpis).toEqual(trailKpis);
    });
  });

  describe('ISS-022 bench and Live display', () => {
    it('shows N/A for sag on the 1:1 bench and for trail KPIs in Live mode', () => {
      act(() => store().setPlatform('floatX2'));
      completeTrailRun();
      act(() => store().setSimulationMode('liveDyno'));
      render(
        <>
          <TopControlBar />
          <KpiTelemetryStrip />
        </>,
      );
      expect(byClass('sag-badge').textContent).toBe('SAGN/A (1:1 Bench)');
      const values = findAll(container, (el) => el.className === 'kpi-card__value');
      expect(values.map((el) => el.textContent)).toEqual(['N/A', 'N/A', 'N/A', 'N/A', 'N/A']);
    });

    it('keeps in-frame sag but blanks trail KPIs in a Live Drop', () => {
      completeTrailRun();
      act(() => store().setSimulationMode('liveDrop'));
      render(<KpiTelemetryStrip />);
      const values = findAll(container, (el) => el.className === 'kpi-card__value');
      expect(values[0].textContent).toBe(`${store().staticSag.staticSagPct.toFixed(1)}%`);
      expect(values.slice(1).map((el) => el.textContent)).toEqual(['N/A', 'N/A', 'N/A', 'N/A']);
    });
  });

  describe('ISS-023 mismatched comparison', () => {
    const deltas = () => findAll(container, (el) => el.textContent.endsWith(' vs A') && el.tagName === 'SPAN');
    const warning = () => one((el) => el.getAttribute('role') === 'status')?.textContent ?? '';

    beforeEach(() => {
      completeTrailRun();
      act(() => store().pinBaseline());
      render(<KpiTelemetryStrip />);
    });

    it('shows all deltas for a like-for-like tuning change', () => {
      act(() => store().updateTuning({ airPsi: store().tuning.airPsi + 10 }));
      completeTrailRun();
      expect(deltas()).toHaveLength(5);
      expect(warning()).toBe('');
    });

    it.each([
      ['component', () => store().setPlatform('floatX2')],
      ['scenario', () => store().setTrailScenario('brakingBumps')],
      ['speed', () => store().setRiderSpeed(store().trail.riderSpeed_mps + 1)],
      ['rig mode', () => store().setRigMode('directBench')],
    ])('suppresses deltas and names a different %s', (name, change) => {
      act(() => store().setViewportMode('isolated'));
      act(change);
      completeTrailRun();
      expect(deltas()).toHaveLength(0);
      expect(warning()).toContain(name);
      act(() => store().setViewportMode('fullBike'));
    });

    it('withholds KPI deltas while the KPIs on screen are from another scenario', () => {
      act(() => store().setTrailScenario('brakingBumps'));
      completeTrailRun();
      act(() => store().setTrailScenario('mixedEnduro'));
      // Only static sag is current until the new solve lands
      expect(deltas()).toHaveLength(1);
    });
  });

  describe('ISS-026 scrubbing', () => {
    const isPlaying = () => playbackController.getTransportSnapshot().isPlaying;
    const playhead = () => playbackController.getFrameView().playheadTime_s;
    const press = () => act(() => props(byLabel('Timeline Scrubber')).onPointerDown?.({ button: 0 }));
    const release = (type: string) => act(() => void window.dispatchEvent(new Event(type)));

    beforeEach(() => {
      completeTrailRun();
      act(() => playbackController.play());
      render(<TransportAndLiveBar />);
    });

    it.each(['pointerup', 'pointercancel'])('holds the playhead until %s, then resumes', (end) => {
      press();
      const held_s = playhead();
      act(() => playbackController.tick(1 / 60));
      expect(playhead()).toBe(held_s);
      release(end);
      expect(isPlaying()).toBe(true);
      act(() => playbackController.tick(1 / 60));
      expect(playhead()).toBeGreaterThan(held_s);
    });

    it('stays paused after scrubbing a paused timeline', () => {
      act(() => playbackController.pause());
      press();
      release('pointerup');
      expect(isPlaying()).toBe(false);
    });
  });
});
