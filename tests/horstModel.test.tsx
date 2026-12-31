/** Experimental Horst bike: the model file, the chain that follows the axle, and its switch. */

// @ts-expect-error -- the project ships no Node typings; vitest itself runs on Node
import { readFileSync } from 'node:fs';
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef } from 'react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { getHorstLinkLut } from '../src/physics/kinematics/horstLinkSolver';
import { FullBikeEnduroRig, type FullBikeRigHandle } from '../src/scene';
import { HORST_DIM, setChainMatrix } from '../src/scene/rigs/HorstBike';
import { selectCadModels, useSimConfigStore } from '../src/store/useSimConfigStore';

extend(THREE as any);

describe('Horst bike model', () => {
  it('has every part the rig puts on screen, and stays under 1.2 MB', () => {
    const file: Uint8Array = readFileSync('public/models/horst-bike.glb');
    expect(file.byteLength).toBeLessThan(1_200_000);
    const jsonLength = new DataView(file.buffer, file.byteOffset).getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jsonLength)));
    const names = gltf.nodes.map((node: { name?: string }) => node.name);
    for (const part of [
      'frame', 'chain', 'chainstay', 'seatstay29er', 'seatstayMullet',
      'rocker', 'rearWheel', 'rearTyre', 'frontWheel', 'brakeHose',
    ]) {
      expect(names).toContain(part);
    }
  });

  it('keeps the chain on the chainring and on the rear axle over the whole stroke', () => {
    const [x0, y0] = HORST_DIM.chainAxle;
    for (const setup of ['29er', 'mullet'] as const) {
      const lut = getHorstLinkLut(setup);
      for (const angle of [0, -0.3, -0.6, -0.9]) {
        const { axle } = lut.evaluatePivotsAtRockerAngle(angle);
        const matrix = new THREE.Matrix4();
        setChainMatrix(matrix, axle.x / 1000, axle.y / 1000);
        const atCrank = new THREE.Vector3(0, 0.06, 0.05).applyMatrix4(matrix);
        expect(atCrank.distanceTo(new THREE.Vector3(0, 0.06, 0.05))).toBeLessThan(1e-9);
        const atAxle = new THREE.Vector3(x0, y0, 0.05).applyMatrix4(matrix);
        expect(atAxle.distanceTo(new THREE.Vector3(axle.x / 1000, axle.y / 1000, 0.05))).toBeLessThan(1e-9);
      }
    }
  });
});

describe('Horst bike switch', () => {
  beforeEach(() => {
    useSimConfigStore.setState({ horstModel: false, capraModel: false, realisticModels: false });
  });

  it('is off by default and swaps with the Capra instead of drawing both', () => {
    expect(useSimConfigStore.getInitialState().horstModel).toBe(false);
    const { setCapraModel, setHorstModel } = useSimConfigStore.getState();
    setCapraModel(true);
    setHorstModel(true);
    expect(useSimConfigStore.getState()).toMatchObject({ horstModel: true, capraModel: false });
    setCapraModel(true);
    expect(useSimConfigStore.getState()).toMatchObject({ horstModel: false, capraModel: true });
  });

  it('brings the CAD fork and shock with it in the full-bike view only', () => {
    const state = useSimConfigStore.getState();
    expect(selectCadModels(state)).toBe(false);
    expect(selectCadModels({ ...state, horstModel: true, viewportMode: 'fullBike' })).toBe(true);
    expect(selectCadModels({ ...state, horstModel: true, viewportMode: 'isolated' })).toBe(false);
  });

  it('keeps the basic bike on screen while the model cannot load', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const canvas: any = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {} };
    const gl: any = {
      render() {}, setSize() {}, setPixelRatio() {}, dispose() {}, forceContextLoss() {},
      renderLists: { dispose() {} }, shadowMap: {},
      xr: { addEventListener() {}, removeEventListener() {} }, domElement: canvas,
    };
    const count = async (enabled: boolean) => {
      useSimConfigStore.getState().setHorstModel(enabled);
      const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as HTMLCanvasElement);
      await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
      let scene!: THREE.Scene;
      await act(async () => {
        scene = root
          .render(<FullBikeEnduroRig ref={createRef<FullBikeRigHandle>()} {...getDefaultTuningForPlatform('fox38')} />)
          .getState().scene;
      });
      let meshes = 0;
      scene.getObjectByName('procedural-bike')!.traverse((o) => { meshes += (o as THREE.Mesh).isMesh ? 1 : 0; });
      await act(async () => root.unmount());
      return meshes;
    };
    const basic = await count(false);
    expect(basic).toBeGreaterThan(50);
    expect(await count(true)).toBe(basic);
  });
});
