/** Gate 4 item 9: no fault or visible jump in the bike's pose at the edges of the controls. */
import { describe, expect, it } from 'vitest';
import { TRAIL_SCENARIOS, getDefaultTuningForPlatform } from '../src/data/models';
import { FullBikeLiveStepper, runFullBikeTrailSimulation } from '../src/physics/solvers';
import { PlaybackController } from '../src/telemetry/playbackController';
import type {
  BikePoseSnapshot,
  BikeSetupTuning,
  SuspensionPlatformId,
  TrailRunConfig,
  WheelSetupId,
} from '../src/types/contracts';

function bike(
  riderMass_kg = 75,
  wheelSetup: WheelSetupId = '29er',
  rear: Exclude<SuspensionPlatformId, 'fox38'> = 'floatX2',
): BikeSetupTuning {
  // Stock dials at every weight: the harshest case, with no pressure or spring rate to match
  const end = (id: SuspensionPlatformId) => ({
    ...getDefaultTuningForPlatform(id),
    riderMass_kg,
    wheelSetup,
  });
  return { front: end('fox38'), rear: end(rear) };
}

const mixed = (riderSpeed_mps = 7.5): TrailRunConfig => ({
  scenarioId: 'mixedEnduro',
  riderSpeed_mps,
});

function load(controller: PlaybackController, setup: BikeSetupTuning, trail: TrailRunConfig) {
  const run = runFullBikeTrailSimulation(setup, trail);
  controller.ingestBikeRun({ ...run, setup, trail });
  return run;
}

type MotionKey =
  | 'chassisHeave_m'
  | 'chassisPitch_rad'
  | 'frontStroke_m'
  | 'rearStroke_m'
  | 'riderHeave_m'
  | 'riderPitch_rad';

/** Upper bounds on how far each part can really move in 1 ms on these courses and drops. */
const MAX_STEP_PER_MS: Record<MotionKey, number> = {
  chassisHeave_m: 0.012,
  chassisPitch_rad: 0.02,
  frontStroke_m: 0.012,
  rearStroke_m: 0.006,
  riderHeave_m: 0.012,
  riderPitch_rad: 0.03,
};
const KEYS = Object.keys(MAX_STEP_PER_MS) as MotionKey[];

const poseOf = (c: PlaybackController): BikePoseSnapshot => ({ ...c.getFrameView().bikePose });

function expectSmooth(a: BikePoseSnapshot, b: BikePoseSnapshot, ms: number, label: string): void {
  for (const key of KEYS) {
    if (!(Math.abs(b[key] - a[key]) <= MAX_STEP_PER_MS[key] * ms)) {
      expect.fail(`${label}: ${key} went from ${a[key]} to ${b[key]} in ${ms} ms`);
    }
  }
}

describe('Trail Run playback', () => {
  it('scrubs to and past the first and last sample without a fault or jump', () => {
    const c = new PlaybackController();
    c.pause();
    const { ends, chassis } = load(c, bike(), mixed());
    const last = ends.front.slab.sampleCount - 1;

    for (const [edge, beyond, near_s, idx] of [
      [0, -5, 0.002, 0],
      [chassis.duration_s, 99, chassis.duration_s - 0.002, last],
    ] as const) {
      c.scrubTo(near_s);
      const near = poseOf(c);
      c.scrubTo(edge);
      const at = poseOf(c);
      expectSmooth(near, at, 2, `edge ${edge} s`);
      expect(at.frontStroke_m).toBeCloseTo(ends.front.slab.stroke_m[idx]!, 7);
      expect(at.rearStroke_m).toBeCloseTo(ends.rear.slab.stroke_m[idx]!, 7);
      c.scrubTo(beyond);
      expect(poseOf(c)).toEqual(at);
    }
  });

  it('keeps moving smoothly when the playback speed changes', () => {
    const c = new PlaybackController();
    load(c, bike(), mixed());
    c.scrubTo(8.9);
    let prev = poseOf(c);
    let prevTime_s = 8.9;
    for (const rate of [1, 0.25, 2, 0.05, 1]) {
      c.setPlaybackRate(rate);
      expect(poseOf(c)).toEqual(prev);
      for (let i = 0; i < 20; i++) {
        c.tick(0.016);
        const time_s = c.getFrameView().playheadTime_s;
        expect(time_s - prevTime_s).toBeCloseTo(0.016 * rate, 9);
        expectSmooth(prev, poseOf(c), 16 * rate, `rate ${rate}`);
        prev = poseOf(c);
        prevTime_s = time_s;
      }
    }
  });

  it('takes a new rider speed or course without moving the clock, clamped to a shorter course', () => {
    const c = new PlaybackController();
    load(c, bike(), mixed());
    c.scrubTo(6);
    load(c, bike(), mixed(15));
    expect(c.getFrameView().playheadTime_s).toBe(6);
    expect(c.getActiveTrailContext()!.trail.riderSpeed_mps).toBe(15);
    c.scrubTo(12);
    load(c, bike(), { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
    expect(c.getFrameView().playheadTime_s).toBe(TRAIL_SCENARIOS.bigDrop.duration_s);
    for (const key of KEYS) expect(Number.isFinite(poseOf(c)[key])).toBe(true);
  });

  for (const wheelSetup of ['29er', 'mullet'] as const) {
    for (const riderMass_kg of [45, 120]) {
      it(`${riderMass_kg} kg ${wheelSetup}: smooth from start to finish on stock dials`, () => {
        const c = new PlaybackController();
        const { chassis } = load(c, bike(riderMass_kg, wheelSetup), mixed());
        c.scrubTo(0);
        let prev = poseOf(c);
        for (let i = 1; i < chassis.sampleCount; i++) {
          c.scrubTo(i * 0.002);
          const next = poseOf(c);
          expectSmooth(prev, next, 2, `t = ${(i * 0.002).toFixed(3)} s`);
          prev = next;
        }
      });
    }
  }
});

describe('Drop Test changes in flight and on landing', () => {
  const changes: readonly (readonly [string, BikeSetupTuning])[] = [
    ['the other rear shock', bike(75, '29er', 'superDeluxeCoil')],
    ['the mullet', bike(75, 'mullet')],
    ['a 45 kg rider', bike(45)],
    ['a 120 kg rider', bike(120)],
  ];
  for (const [name, next] of changes) {
    // In the air, near full compression, and rebounding
    it.each([0.3, 0.57, 0.7])(`${name} at %f s: no jump, then on to the new sag`, (at_s) => {
      const c = new PlaybackController();
      c.setMode('liveDrop');
      let setup = bike();
      const stepper = new FullBikeLiveStepper(setup, { dropHeight_m: 1.2 });
      const show = () => {
        const end = (e: 'front' | 'rear') => ({
          packet: stepper.getPacket(e),
          curves: stepper.getCurves(e),
          staticSag: stepper.getStaticSag(e),
        });
        c.ingestBikeLiveTick({
          ends: { front: end('front'), rear: end('rear') },
          chassis: stepper.getChassisSample(),
          setup,
        });
        return poseOf(c);
      };
      while (stepper.getSimTime_s() < at_s) stepper.advance(0.001);
      let prev = show();
      setup = next;
      stepper.patchSetup(next);
      expectSmooth(prev, show(), 1, 'patch');
      c.selectPlatform(next.rear.platformId);
      for (let i = 0; i < 6000; i++) {
        stepper.advance(0.001);
        const pose = show();
        expectSmooth(prev, pose, 1, `t = ${stepper.getSimTime_s().toFixed(3)} s`);
        prev = pose;
      }
      for (const e of ['front', 'rear'] as const) {
        const { stroke_m } = stepper.getLatestSample(e);
        expect(Math.abs(stroke_m - stepper.getStaticSag(e).staticSag_m)).toBeLessThan(1e-3);
      }
    });
  }
});
