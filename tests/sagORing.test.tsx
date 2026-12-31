/**
 * T-01 (#127): the sag O-ring is pushed to the furthest travel of the run, stays there, and resets
 * when a new run starts.
 */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef, type ReactElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import {
  createLiveTraceWindow,
  FullBikeLiveStepper,
  LiveSimulationStepper,
} from '../src/physics/solvers/liveStepper';
import { computeStaticCurves, solveStaticSag } from '../src/physics/solvers/staticSagSolver';
import {
  FloatX2HybridRig,
  Fox38HybridRig,
  type ProceduralRigHandle,
  SuperDeluxeCoilHybridRig,
} from '../src/scene';
import { FOX38_DIM, oRingStroke_m, SHOCK_230X65_DIM } from '../src/scene/rigs/rigTypes';
import { PlaybackController, type TrailRunRecord } from '../src/telemetry/playbackController';
import type { SuspensionPlatformId, TelemetrySampleCursor } from '../src/types/contracts';

extend(THREE as any);

// A stand-in for the .glb files, which only a browser can load
vi.mock('@react-three/drei', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGLTF: Object.assign(
    () => {
      const scene = new THREE.Group();
      const lower = new THREE.Group();
      lower.name = 'lower';
      scene.add(lower);
      return { scene };
    },
    { preload: () => undefined },
  ),
}));

/** 1 s at the trace's own rate with a one-sample spike, shorter than a drawn frame. */
function trailRecord(platformId: SuspensionPlatformId, peak_m: number): TrailRunRecord {
  const tuning = getDefaultTuningForPlatform(platformId);
  const trace = createLiveTraceWindow();
  const seed = new LiveSimulationStepper('liveDrop', tuning);
  const sample: TelemetrySampleCursor = { ...seed.getLatestSample() };
  const rate = seed.getPacket().traceSlab.sampleRate_Hz;
  for (let i = 0; i <= rate; i += 1) {
    sample.time_s = i / rate;
    sample.stroke_m = i === Math.round(rate * 0.5) ? peak_m : 0.01;
    trace.push(sample);
  }
  // Cut the window's unfilled tail off, as a solved run has none
  const slab = { ...trace.viewSlab(), sampleCount: rate + 1, duration_s: 1 };
  return {
    slab,
    curves: computeStaticCurves(tuning),
    staticSag: solveStaticSag(tuning),
    tuning,
    trail: {} as TrailRunRecord['trail'],
    kpis: {} as TrailRunRecord['kpis'],
  };
}

describe('travel marks: Trail Run', () => {
  const setup = (peak_m = 0.12) => {
    const controller = new PlaybackController();
    controller.ingestTrailRun(trailRecord('fox38', peak_m));
    return { controller, mark: () => controller.getFrameView().travelMarks.front_m };
  };

  it('is pushed by a peak between two frames and then stays, through scrubbing and looping', () => {
    const { controller, mark } = setup();
    controller.scrubTo(0.3);
    expect(mark()).toBeCloseTo(0.01, 6);
    controller.scrubTo(0.49);
    controller.tick(0.05); // 0.54 s: the spike at 0.50 s is never drawn
    expect(controller.getFrameView().current.stroke_m).toBeCloseTo(0.01, 6);
    expect(mark()).toBeCloseTo(0.12, 6);
    expect(controller.getFrameView().travelMarks.current_m).toBeCloseTo(0.12, 6);
    controller.scrubTo(0.1);
    expect(mark()).toBeCloseTo(0.12, 6);
    for (let i = 0; i < 30; i += 1) controller.tick(0.05);
    expect(mark()).toBeCloseTo(0.12, 6);
  });

  it('counts a peak passed by the loop wrap', () => {
    const { controller, mark } = setup();
    controller.scrubTo(0.3);
    controller.pause();
    const record = trailRecord('fox38', 0.01);
    record.slab.stroke_m[record.slab.sampleCount - 1] = 0.15;
    controller.ingestTrailRun(record);
    controller.scrubTo(0);
    controller.play();
    for (let i = 0; i < 19; i += 1) controller.tick(0.05);
    controller.tick(0.049);
    controller.tick(0.05); // wraps straight past the last sample
    expect(mark()).toBeCloseTo(0.15, 6);
  });

  it('resets on a new solve and on a mode change', () => {
    const { controller, mark } = setup();
    controller.scrubTo(1);
    expect(mark()).toBeCloseTo(0.12, 6);
    controller.ingestTrailRun(trailRecord('fox38', 0.05));
    expect(mark()).toBeCloseTo(0.05, 6);
    controller.setMode('liveDrop');
    expect(mark()).toBe(0);
  });
});

describe('travel marks: Live', () => {
  const feed = (controller: PlaybackController, stepper: LiveSimulationStepper, tuning: any) =>
    controller.ingestLiveTick({
      packet: stepper.getPacket(),
      curves: stepper.getCurves(),
      staticSag: stepper.getStaticSag(),
      tuning,
    });

  it('keeps the drop peak, even from between ticks, until the next Drop Now', () => {
    const tuning = getDefaultTuningForPlatform('fox38');
    const stepper = new LiveSimulationStepper('liveDrop', tuning, { dropHeight_m: 1.5 });
    const controller = new PlaybackController();
    controller.setMode('liveDrop');
    feed(controller, stepper, tuning);
    for (let i = 0; i < 40; i += 1) stepper.advance(0.05);
    feed(controller, stepper, tuning); // one tick for the whole landing
    const slab = stepper.getPacket().traceSlab;
    const peak = Math.max(...slab.stroke_m.subarray(0, stepper.getPacket().traceSampleCount));
    const { travelMarks } = controller.getFrameView();
    expect(peak).toBeGreaterThan(stepper.getLatestSample().stroke_m + 0.01);
    expect(travelMarks.front_m).toBeGreaterThanOrEqual(peak - 1e-7);

    stepper.triggerDrop(0.5);
    feed(controller, stepper, tuning);
    expect(travelMarks.front_m).toBeLessThan(0.02);
  });

  it('marks both ends of the full bike and resets them on Drop Now', () => {
    const setup = {
      front: getDefaultTuningForPlatform('fox38'),
      rear: getDefaultTuningForPlatform('floatX2'),
    };
    const stepper = new FullBikeLiveStepper(setup, { dropHeight_m: 1.5 });
    const controller = new PlaybackController();
    controller.setMode('liveDrop');
    const feedBike = () =>
      controller.ingestBikeLiveTick({
        ends: {
          front: {
            packet: stepper.getPacket('front'),
            curves: stepper.getCurves('front'),
            staticSag: stepper.getStaticSag('front'),
          },
          rear: {
            packet: stepper.getPacket('rear'),
            curves: stepper.getCurves('rear'),
            staticSag: stepper.getStaticSag('rear'),
          },
        },
        chassis: stepper.getChassisSample(),
        setup,
      });
    feedBike();
    for (let i = 0; i < 40; i += 1) {
      stepper.advance(0.05);
      feedBike();
    }
    const { travelMarks, bikePose } = controller.getFrameView();
    expect(travelMarks.front_m).toBeGreaterThan(bikePose.frontStroke_m + 0.005);
    expect(travelMarks.rear_m).toBeGreaterThan(bikePose.rearStroke_m + 0.002);
    stepper.triggerDrop(1.0);
    feedBike();
    expect(travelMarks.front_m).toBeLessThan(0.02);
    expect(travelMarks.rear_m).toBeLessThan(0.01);
  });
});

async function createSceneRoot(element: ReactElement) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const canvas: any = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {} };
  const gl: any = {
    render() {},
    setSize() {},
    setPixelRatio() {},
    dispose() {},
    forceContextLoss() {},
    renderLists: { dispose() {} },
    shadowMap: {},
    xr: { addEventListener() {}, removeEventListener() {} },
    domElement: canvas,
  };
  const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as HTMLCanvasElement);
  await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
  let store: any;
  await act(async () => {
    store = root.render(element);
  });
  return { root, scene: store.getState().scene as THREE.Scene };
}

const DIALS = { lscClicksOut: 1, hscClicksOut: 1, lsrClicksOut: 1, hsrClicksOut: 1 };

type Mount = 'fixed' | 'onMovingPart' | 'besideMovingPart';
const RIGS = [
  {
    name: 'fox38',
    group: 'fox38-sag-oring',
    max: FOX38_DIM.maxStroke_m,
    mount: (_cad: boolean): Mount => 'fixed',
    render: (ref: any, forceCad: boolean) => (
      <Fox38HybridRig ref={ref} forceCad={forceCad} damperVariantId="grip2" volumeTokens={1} {...DIALS} />
    ),
  },
  {
    name: 'float x2',
    group: 'float-x2-sag-oring',
    max: SHOCK_230X65_DIM.maxStroke_m,
    // The CAD X2 slides its air can up a fixed body, so its ring climbs like the fork's
    mount: (cad: boolean): Mount => (cad ? 'fixed' : 'onMovingPart'),
    render: (ref: any, forceCad: boolean) => (
      <FloatX2HybridRig ref={ref} forceCad={forceCad} volumeTokens={1} {...DIALS} />
    ),
  },
  {
    name: 'super deluxe',
    group: 'rc2t-sag-oring',
    max: SHOCK_230X65_DIM.maxStroke_m,
    // The CAD shaft is part of the model, so the ring moves alongside it instead of inside its group
    mount: (cad: boolean): Mount => (cad ? 'besideMovingPart' : 'onMovingPart'),
    render: (ref: any, forceCad: boolean) => (
      <SuperDeluxeCoilHybridRig
        ref={ref}
        forceCad={forceCad}
        coilRate_lbIn={400}
        coilPreloadTurns={1}
        hboPosition={3}
        {...DIALS}
      />
    ),
  },
];

describe('sag O-ring on the rigs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never sits behind the seal or past full travel', () => {
    expect(oRingStroke_m(0.02, 0.1, 0.17)).toBe(0.1);
    expect(oRingStroke_m(0.12, 0.1, 0.17)).toBe(0.12);
    expect(oRingStroke_m(-0.01, 0, 0.17)).toBe(0);
    expect(oRingStroke_m(0, 0.3, 0.17)).toBe(0.17);
  });

  for (const cad of [false, true]) {
    for (const rig of RIGS) {
      it(`${rig.name} (${cad ? 'CAD' : 'procedural'}) holds the ring at the mark`, async () => {
        if (cad) vi.stubGlobal('window', globalThis);
        const ref = createRef<ProceduralRigHandle>();
        const { root, scene } = await createSceneRoot(rig.render(ref, cad));
        const ring = scene.getObjectByName(rig.group)!;
        expect(ring).toBeDefined();
        const mount = rig.mount(cad);
        // Group offset for a given stroke and mark
        const at = (stroke: number, mark: number) =>
          mount === 'fixed' ? mark : mount === 'onMovingPart' ? -mark : stroke - mark;
        const deep = rig.max * 0.8;
        ref.current!.applyState(deep, 0, false, deep);
        expect(ring.position.y).toBeCloseTo(at(deep, deep), 9);
        ref.current!.applyState(rig.max * 0.2, 0, false, deep);
        expect(ring.position.y).toBeCloseTo(at(rig.max * 0.2, deep), 9);
        ref.current!.applyState(rig.max * 0.2, 0, false, 0); // new run
        expect(ring.position.y).toBeCloseTo(at(rig.max * 0.2, rig.max * 0.2), 9);
        await act(async () => root.unmount());
      });
    }
  }
});
