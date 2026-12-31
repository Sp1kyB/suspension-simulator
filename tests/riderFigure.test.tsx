/** M6-08: feet stay on the pedals and hands on the bars through the solver's whole rider motion. */
import { createRoot, extend } from '@react-three/fiber';
import { act, createRef } from 'react';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform, TRAIL_SCENARIOS } from '../src/data/models';
import { computeRiderFrameLever_m } from '../src/physics/components/riderBody';
import { FRAME_CG_X_M } from '../src/physics/constants/oemSpecs';
import { runFullBikeTrailSimulation } from '../src/physics/solvers';
import { FullBikeEnduroRig, type FullBikeRigHandle } from '../src/scene/rigs/FullBikeEnduroRig';
import { HAND_HALF_SPACING_M, PEDALS, RIDER_LIMBS_M } from '../src/scene/rigs/RiderFigure';
import { PlaybackController } from '../src/telemetry/playbackController';
import type { BikeSetupTuning } from '../src/types/contracts';

extend(THREE as never);

async function mount(tuning: BikeSetupTuning['front']) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const canvas: any = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {} };
  const gl: any = {
    render() {}, setSize() {}, setPixelRatio() {}, dispose() {}, forceContextLoss() {},
    renderLists: { dispose() {} }, shadowMap: {},
    xr: { addEventListener() {}, removeEventListener() {} }, domElement: canvas,
  };
  const rig = createRef<FullBikeRigHandle>();
  const root = createRoot(canvas as HTMLCanvasElement);
  await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
  let scene!: THREE.Scene;
  await act(async () => {
    scene = root.render(<FullBikeEnduroRig ref={rig} {...tuning} />).getState().scene;
  });
  return { rig: rig.current!, scene, unmount: () => act(async () => root.unmount()) };
}

describe('RiderFigure', () => {
  for (const wheelSetup of ['29er', 'mullet'] as const) {
    it(`${wheelSetup}: pitches about the solver's rider centre`, async () => {
      const front = { ...getDefaultTuningForPlatform('fox38', 75), wheelSetup };
      const { rig, scene, unmount } = await mount(front);
      const controller = new PlaybackController();
      const headAt = (riderPitch_rad: number) => {
        const view = controller.getFrameView();
        rig.applyPose({ ...view, bikePose: { ...view.bikePose, riderHeave_m: -0.05, riderPitch_rad } });
        return scene.getObjectByName('rider-head')!.position.clone();
      };
      const [down, level, up] = [headAt(-0.02), headAt(0), headAt(0.02)];
      // A small rotation lifts a point by angle x distance ahead of the centre
      const centreX_m = level.x - (up.y - down.y) / 0.04;
      expect(centreX_m).toBeCloseTo(FRAME_CG_X_M + computeRiderFrameLever_m(75, wheelSetup), 2);
      await unmount();
    });
  }

  for (const [riderMass_kg, wheelSetup] of [[45, '29er'], [75, 'mullet'], [120, '29er']] as const) {
    it(`${riderMass_kg} kg ${wheelSetup}: feet and hands within 1 mm, limbs keep their length`, async () => {
      const front = { ...getDefaultTuningForPlatform('fox38', riderMass_kg), wheelSetup };
      const setup: BikeSetupTuning = {
        front,
        rear: { ...getDefaultTuningForPlatform('floatX2', riderMass_kg), wheelSetup },
      };
      const { rig, scene, unmount } = await mount(front);
      const controller = new PlaybackController();
      const local = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
      const bar = () => local('rider-hand-right').sub(local('rider-hand-left'));

      for (const scenarioId of ['bigDrop', 'mixedEnduro'] as const) {
        const trail = { scenarioId, riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps };
        const run = runFullBikeTrailSimulation(setup, trail);
        controller.ingestBikeRun({ ...run, setup, trail });
        let moved_m = 0;
        let rest: THREE.Vector3 | null = null;
        for (let t = 0; t <= run.chassis.duration_s; t += 0.05) {
          controller.scrubTo(t);
          rig.applyPose(controller.getFrameView());
          scene.updateMatrixWorld(true);
          const figure = scene.getObjectByName('rider-figure')!;
          const toWorld = (v: THREE.Vector3) => figure.localToWorld(v);
          for (const pedal of PEDALS) {
            const foot = local(`rider-foot-${pedal.name}`);
            expect(foot.distanceTo(toWorld(new THREE.Vector3(pedal.x, pedal.y, pedal.z)))).toBeLessThan(0.001);
            expect(local(`rider-pedal-${pedal.name}`).distanceTo(foot)).toBeLessThan(0.001);
            const knee = local(`rider-knee-${pedal.name}`);
            expect(knee.distanceTo(foot)).toBeCloseTo(RIDER_LIMBS_M.shin, 3);
          }
          expect(bar().length()).toBeCloseTo(2 * HAND_HALF_SPACING_M, 3);
          for (const side of ['right', 'left']) {
            const reach = local(`rider-elbow-${side}`).distanceTo(local(`rider-hand-${side}`));
            expect(reach).toBeCloseTo(RIDER_LIMBS_M.forearm, 3);
          }
          const head = figure.worldToLocal(local('rider-head'));
          rest ??= head.clone();
          moved_m = Math.max(moved_m, head.distanceTo(rest));
        }
        expect(moved_m).toBeGreaterThan(0.02);
      }
      await unmount();
    });
  }
});
