/**
 * ISS-019 (Full Bike tyres off the ground plane) regression. Mounts the real FullBikeEnduroRig and
 * measures both tyre-to-ground gaps from the world transforms of its wheel groups.
 */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef } from 'react';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform, TRAIL_SCENARIOS } from '../src/data/models';
import { computeRiderFrameLever_m } from '../src/physics/components/riderBody';
import { FullBikeSolver } from '../src/physics/solvers/fullBikeSolver';
import { getFrameGeometry } from '../src/physics/constants/frameGeometry';
import {
  getHorstLinkLut,
  measureHorstLinkClosureErrorMm,
} from '../src/physics/kinematics/horstLinkSolver';
import { runFullBikeTrailSimulation, runTrailSimulation } from '../src/physics/solvers';
import { LiveSimulationStepper } from '../src/physics/solvers/liveStepper';
import { FullBikeEnduroRig, type FullBikeRigHandle } from '../src/scene/rigs/FullBikeEnduroRig';
import { PlaybackController } from '../src/telemetry/playbackController';
import type { SuspensionTuningParams } from '../src/types/contracts';

extend(THREE as any);

const FLUSH_M = 1e-6;
const DYNO = { frequency_Hz: 3.5, amplitude_m: 0.02, midStrokeBiasFraction: 0.4 };

/** Mount the rig headlessly and return a probe for the [front, rear] tyre-to-ground gaps [m]. */
async function mountRig(tuning: SuspensionTuningParams) {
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
  const rig = createRef<FullBikeRigHandle>();
  const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as HTMLCanvasElement);
  await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
  let scene!: THREE.Scene;
  await act(async () => {
    const store = root.render(<FullBikeEnduroRig ref={rig} {...tuning} />);
    scene = store.getState().scene;
  });

  const geom = getFrameGeometry(tuning.wheelSetup);
  const gap = (name: string, radius_mm: number) =>
    scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()).y - radius_mm / 1000;
  return {
    gaps(controller: PlaybackController): [number, number] {
      rig.current!.applyPose(controller.getFrameView());
      scene.updateMatrixWorld(true);
      const frontName = tuning.wheelSetup === '27.5' ? 'front-wheel-27-5' : 'front-wheel-29';
      const rearName = tuning.wheelSetup === '29er' ? 'rear-wheel-29' : 'rear-wheel-27-5';
      return [
        gap(frontName, geom.frontWheelRadius_mm),
        gap(rearName, geom.rearWheelRadius_mm),
      ];
    },
    unmount: () => act(async () => root.unmount()),
  };
}

describe('ISS-019 — both Full Bike tyres sit on the ground plane', () => {
  for (const platformId of ['fox38', 'floatX2', 'superDeluxeCoil'] as const) {
    for (const wheelSetup of ['29er', 'mullet', '27.5'] as const) {
      const tuning = { ...getDefaultTuningForPlatform(platformId), wheelSetup };

      it(`${platformId} ${wheelSetup}: flush at static sag`, async () => {
        const probe = await mountRig(tuning);
        const stepper = new LiveSimulationStepper('liveDrop', tuning, { dropHeight_m: 0 }, DYNO);
        const packet = stepper.getPacket();
        const staticSag = stepper.getStaticSag();
        const controller = new PlaybackController();
        controller.setMode('liveDrop');
        controller.ingestLiveTick({
          packet: {
            ...packet,
            latest: {
              ...packet.latest,
              stroke_m: staticSag.staticSag_m,
              wheelTravel_m: staticSag.wheelSag_m,
              terrainZ_m: 0,
              sprungZ_m: staticSag.eqSprungZ_m,
              unsprungZ_m: staticSag.eqUnsprungZ_m,
              rockerAngle_rad:
                platformId === 'fox38'
                  ? 0
                  : getHorstLinkLut(wheelSetup).evaluateFromStrokeMm(staticSag.staticSag_m * 1000)
                      .rockerAngle_rad,
            },
          },
          curves: stepper.getCurves(),
          staticSag,
          tuning,
        });
        const [front_m, rear_m] = probe.gaps(controller);
        await probe.unmount();
        expect(Math.abs(front_m), 'front gap').toBeLessThan(FLUSH_M);
        expect(Math.abs(rear_m), 'rear gap').toBeLessThan(FLUSH_M);
      });

      it(`${platformId} ${wheelSetup}: level with the active wheel all along a trail run`, async () => {
        const probe = await mountRig(tuning);
        const scenarioId = 'mixedEnduro' as const;
        const trail = { scenarioId, riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps };
        const run = runTrailSimulation(tuning, trail);
        const controller = new PlaybackController();
        controller.ingestTrailRun({ ...run, tuning, trail });

        let worst_m = 0;
        let worstClosure_mm = 0;
        let maxPitch_rad = 0;
        let maxClearance_m = 0;
        for (let t = 0; t < run.slab.duration_s; t += 0.02) {
          controller.scrubTo(t);
          const { current, bikePose } = controller.getFrameView();
          const clearance_m = Math.max(0, current.unsprungZ_m - current.terrainZ_m);
          for (const gap_m of probe.gaps(controller)) {
            worst_m = Math.max(worst_m, Math.abs(gap_m - clearance_m));
          }
          worstClosure_mm = Math.max(
            worstClosure_mm,
            measureHorstLinkClosureErrorMm(bikePose.rearPivots_mm!, wheelSetup),
          );
          maxPitch_rad = Math.max(maxPitch_rad, Math.abs(bikePose.chassisPitch_rad));
          maxClearance_m = Math.max(maxClearance_m, clearance_m);
        }
        await probe.unmount();
        expect(worst_m).toBeLessThan(FLUSH_M);
        expect(worstClosure_mm).toBeLessThan(1e-9);
        expect(maxClearance_m).toBeGreaterThan(0.1); // the run really leaves the ground
        expect(maxPitch_rad).toBeGreaterThan(0.01);
        expect(maxPitch_rad).toBeLessThan(0.2); // about 11 deg: full travel over the wheelbase
      });
    }
  }

  it('keeps both tyres down on the dyno, which drives the wheel against a clamped chassis', async () => {
    const tuning = { ...getDefaultTuningForPlatform('floatX2'), rigMode: 'directBench' as const };
    const probe = await mountRig(tuning);
    const stepper = new LiveSimulationStepper('liveDyno', tuning, { dropHeight_m: 1 }, DYNO);
    const controller = new PlaybackController();
    controller.setMode('liveDyno');
    for (let i = 0; i < 20; i++) {
      stepper.advance(0.02);
      controller.ingestLiveTick({
        packet: stepper.getPacket(),
        curves: stepper.getCurves(),
        staticSag: stepper.getStaticSag(),
        tuning,
      });
      for (const gap_m of probe.gaps(controller)) expect(Math.abs(gap_m)).toBeLessThan(FLUSH_M);
    }
    await probe.unmount();
  });
});

describe('M6-06 — a full-bike run puts each tyre on its own terrain', () => {
  for (const wheelSetup of ['29er', 'mullet'] as const) {
    for (const scenarioId of Object.keys(TRAIL_SCENARIOS) as (keyof typeof TRAIL_SCENARIOS)[]) {
      it(`${scenarioId} ${wheelSetup}: true elevation at both ends`, async () => {
        const front = { ...getDefaultTuningForPlatform('fox38'), wheelSetup };
        const rear = { ...getDefaultTuningForPlatform('superDeluxeCoil'), wheelSetup };
        const setup = { front, rear };
        const trail = { scenarioId, riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps };
        const run = runFullBikeTrailSimulation(setup, trail);
        const probe = await mountRig(front);
        const controller = new PlaybackController();
        controller.ingestBikeRun({ ...run, setup, trail });

        let worst_m = 0;
        let maxPitch_rad = 0;
        for (let i = 0; i < run.chassis.sampleCount; i += 10) {
          controller.scrubTo(run.chassis.time_s[i]!);
          const [front_m, rear_m] = probe.gaps(controller);
          const height_m = (end: 'front' | 'rear') => {
            const { slab } = run.ends[end];
            return Math.max(slab.unsprungZ_m[i]!, slab.terrainZ_m[i]!);
          };
          worst_m = Math.max(
            worst_m,
            Math.abs(front_m - height_m('front')),
            Math.abs(rear_m - height_m('rear')),
          );
          const { bikePose } = controller.getFrameView();
          maxPitch_rad = Math.max(maxPitch_rad, Math.abs(bikePose.chassisPitch_rad));
        }
        await probe.unmount();
        expect(worst_m).toBeLessThan(1e-5); // Float32 time stamps
        expect(maxPitch_rad).toBeLessThan(1);
      });
    }
  }

  it('gives the rider motion relative to the frame, and none for the single-end model', () => {
    const setup = {
      front: getDefaultTuningForPlatform('fox38'),
      rear: getDefaultTuningForPlatform('floatX2'),
    };
    const trail = { scenarioId: 'bigDrop' as const, riderSpeed_mps: TRAIL_SCENARIOS.bigDrop.defaultSpeed_mps };
    const run = runFullBikeTrailSimulation(setup, trail);
    const controller = new PlaybackController();
    controller.ingestBikeRun({ ...run, setup, trail });
    const pose = controller.getFrameView().bikePose;
    controller.scrubTo(0);
    expect(pose.riderHeave_m).toBeCloseTo(0, 6);
    expect(pose.riderPitch_rad).toBeCloseTo(0, 6);

    // The solver owns the masses the lever comes from
    const { xD_m, xB_m } = new FullBikeSolver(setup).riderBodyParams!;
    const lever_m = computeRiderFrameLever_m(setup.front.riderMass_kg, '29er');
    expect(lever_m).toBeCloseTo(xD_m - xB_m, 12);
    let largest_m = 0;
    const c = run.chassis;
    for (let i = 0; i < c.sampleCount; i += 25) {
      controller.scrubTo(c.time_s[i]!);
      const heave_m = c.riderHeave_m[i]! - (c.frameHeave_m[i]! + lever_m * c.framePitch_rad[i]!);
      expect(pose.riderHeave_m).toBeCloseTo(heave_m, 5);
      expect(pose.riderPitch_rad).toBeCloseTo(c.riderPitch_rad[i]! - c.framePitch_rad[i]!, 5);
      largest_m = Math.max(largest_m, Math.abs(heave_m));
    }
    expect(largest_m).toBeGreaterThan(0.03);

    controller.ingestTrailRun({ ...run.ends.front, tuning: setup.front, trail });
    expect(pose.riderHeave_m).toBe(0);
    expect(pose.riderPitch_rad).toBe(0);
  });
});
