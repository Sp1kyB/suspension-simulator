/**
 * ISS-030 (Full Bike clipped / drop above the frame / dark frame), ISS-031 (Fox 38 cropped) and
 * ISS-047 (passive end ignores the stored setup) regressions. Mounts the real viewport scene and
 * projects the drawn vertices through its camera.
 */

import { createRoot, extend } from '@react-three/fiber';
import { act } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { LiveSimulationStepper } from '../src/physics/solvers/liveStepper';
import { solveStaticSag } from '../src/physics/solvers/staticSagSolver';
import { SceneContent } from '../src/scene/SimViewportCanvas';
import { RIG_PALETTE } from '../src/scene/rigs/rigTypes';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';

extend(THREE as any);

/** 3D canvas sizes measured in Chromium at 1280x800 and 1440x900 (trail run, then drop test). */
const CANVASES = [
  [505, 548],
  [571, 648],
  [505, 495],
] as const;

const initial = useSimConfigStore.getState();
afterEach(() => useSimConfigStore.setState(initial, true));

async function mountScene(width: number, height: number) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const listeners = { addEventListener() {}, removeEventListener() {} };
  const canvas: any = { width, height, style: {}, ownerDocument: listeners, ...listeners };
  canvas.getRootNode = () => listeners;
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
  const root = createRoot(canvas as HTMLCanvasElement);
  await root.configure({
    gl,
    frameloop: 'never',
    size: { width, height, top: 0, left: 0 },
    camera: { fov: 35, near: 0.05, far: 40, position: [0.22, 0.72, 2.38] },
  });
  let store!: ReturnType<typeof root.render>;
  await act(async () => {
    store = root.render(<SceneContent driveClock={false} />);
  });
  const { scene, camera, advance } = store.getState();
  let time_s = 0;
  return {
    scene,
    frame: () => act(async () => advance((time_s += 0.016))),
    /** Largest |NDC| on each screen axis over every vertex of the named rig; 1 is the edge. */
    extent(name: string) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      let x = 0;
      let y = 0;
      scene.getObjectByName(name)!.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          v.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
          x = Math.max(x, Math.abs(v.x));
          y = Math.max(y, Math.abs(v.y));
        }
      });
      return { x, y };
    },
    unmount: () => act(async () => root.unmount()),
  };
}

function ingestDrop(stepper: LiveSimulationStepper) {
  playbackController.ingestLiveTick({
    packet: stepper.getPacket(),
    curves: stepper.getCurves(),
    staticSag: stepper.getStaticSag(),
    tuning: useSimConfigStore.getState().tuning,
  });
}

describe('ISS-030 — the Full Bike stays inside the viewport', () => {
  for (const [width, height] of CANVASES) {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
      it(`${width}x${height} ${wheelSetup}: at rest and through a 2 m drop`, async () => {
        useSimConfigStore.getState().setWheelSetup(wheelSetup);
        useSimConfigStore.getState().setSimulationMode('liveDrop');
        playbackController.setMode('liveDrop');
        const stepper = new LiveSimulationStepper(
          'liveDrop',
          useSimConfigStore.getState().tuning,
          { dropHeight_m: 0.5 },
          { frequency_Hz: 3.5, amplitude_m: 0.02, midStrokeBiasFraction: 0.4 },
        );
        for (let i = 0; i < 100; i++) stepper.advance(0.02); // landed and settled
        ingestDrop(stepper);
        const view = await mountScene(width, height);
        await view.frame();
        const rest = view.extent('bike-root');
        expect(rest.x, 'rest x').toBeLessThan(0.98);
        expect(rest.y, 'rest y').toBeLessThan(0.9);
        expect(rest.x, 'not needlessly small').toBeGreaterThan(0.85);

        stepper.triggerDrop(2.0);
        let highest_m = 0;
        for (let i = 0; i < 60; i++) {
          ingestDrop(stepper);
          await view.frame();
          highest_m = Math.max(highest_m, playbackController.getFrameView().bikePose.chassisHeave_m);
          const at = view.extent('bike-root');
          expect(at.x, `drop x, tick ${i}`).toBeLessThan(1);
          expect(at.y, `drop y, tick ${i}`).toBeLessThan(1);
          stepper.advance(0.02);
        }
        expect(highest_m).toBeGreaterThan(1.8);
        await view.unmount();
      });
    }
  }

  it('draws a frame colour that stands out from the background (3:1)', () => {
    const luminance = (hex: string) => {
      const c = new THREE.Color(hex); // linear RGB
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
    const ratio = (luminance(RIG_PALETTE.frameMatte) + 0.05) / (luminance('#0c1219') + 0.05);
    expect(ratio).toBeGreaterThan(3);
  });
});

describe('ISS-031 — the isolated Fox 38 fits from dials to dropouts', () => {
  for (const [width, height] of CANVASES) {
    it(`${width}x${height}: whole fork in frame at top-out and full travel`, async () => {
      useSimConfigStore.getState().setViewportMode('isolated');
      const view = await mountScene(width, height);
      const lowers = view.scene.getObjectByName('fox38-lowers')!;
      for (const stroke_m of [0, 0.17]) {
        lowers.position.y = stroke_m;
        const at = view.extent('fox38-procedural-rig');
        expect(at.x).toBeLessThan(0.98);
        expect(at.y).toBeLessThan(0.9);
      }
      await view.unmount();
    });
  }
});

describe('ISS-047 — the passive Full Bike end uses its stored setup', () => {
  it('draws the stored GRIP X2 fork, its tokens and its sag behind an active rear shock', async () => {
    const store = () => useSimConfigStore.getState();
    store().setDamperVariant('gripX2');
    store().updateTuning({ volumeTokens: 4, airPsi: 130 });
    const fork = store().tuning;
    store().setPlatform('floatX2');
    store().setSimulationMode('liveDrop');
    playbackController.setMode('liveDrop');
    const stepper = new LiveSimulationStepper('liveDrop', store().tuning, { dropHeight_m: 0.5 }, {
      frequency_Hz: 3.5,
      amplitude_m: 0.02,
      midStrokeBiasFraction: 0.4,
    });
    ingestDrop(stepper);

    const view = await mountScene(505, 548);
    await view.frame();
    const rig = view.scene.getObjectByName('fox38-procedural-rig')!;
    let tokens = 0;
    rig.traverse((node) => {
      if ((node as THREE.InstancedMesh).isInstancedMesh) tokens = (node as THREE.InstancedMesh).count;
    });
    expect(tokens).toBe(4);

    const sag_m = solveStaticSag(fork).staticSag_m;
    const defaultSag_m = solveStaticSag(getDefaultTuningForPlatform('fox38')).staticSag_m;
    expect(Math.abs(sag_m - defaultSag_m)).toBeGreaterThan(0.005);
    expect(rig.getObjectByName('fox38-lowers')!.position.y).toBeCloseTo(sag_m, 6);
    await view.unmount();
  });

  it('draws the stored rear shock dials behind an active fork', async () => {
    const store = () => useSimConfigStore.getState();
    const spin = (scene: THREE.Scene) => {
      const out: number[] = [];
      scene.getObjectByName('rear-shock-mount')!.traverse((n) => {
        out.push(n.rotation.y);
      });
      return out;
    };
    const defaults = await mountScene(505, 548);
    const before = spin(defaults.scene);
    await defaults.unmount();

    store().setPlatform('floatX2');
    store().updateTuning({ lscClicksOut: 2, hscClicksOut: 1 });
    store().setPlatform('fox38');
    const tuned = await mountScene(505, 548);
    expect(spin(tuned.scene)).not.toEqual(before);
    await tuned.unmount();
  });
});
