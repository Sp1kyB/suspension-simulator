/**
 * Gate 5.1 & Headless Hybrid CAD Rig Verification (M7-01, M7-02)
 * Verifies:
 *  - Local offline /draco/ decoders exist and are non-empty
 *  - All suspension and modular bike .glb files are valid glTF 2.0 binaries within Gate 5.1 budgets
 *  - Hybrid suspension rigs & FullBikeEnduroRig fall back cleanly in Node and stay 0-commit across 300 frames
 */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef, Profiler } from 'react';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import {
  FloatX2HybridRig,
  Fox38HybridRig,
  FullBikeEnduroRig,
  type FullBikeRigHandle,
  type ProceduralRigHandle,
  SuperDeluxeCoilHybridRig,
} from '../src/scene';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { applyDialAngles } from '../src/scene/rigs/CadSuspensionRigs';
import { FOX38_DIM, SHOCK_230X65_DIM } from '../src/scene/rigs/rigTypes';

extend(THREE as any);

interface NodeFs {
  existsSync(url: URL): boolean;
  statSync(url: URL): { size: number };
  readFileSync(url: URL): Uint8Array;
}

declare const process: { getBuiltinModule(id: 'node:fs'): NodeFs };
const fs = process.getBuiltinModule('node:fs');

const DRACO_BASE_URL = new URL('../public/draco/', import.meta.url);
const MODELS_BASE_URL = new URL('../public/models/', import.meta.url);

const SUSPENSION_GLBS = [
  'fox-fork.glb',
  'float-x2.glb',
  'super-deluxe-coil.glb',
] as const;

function readGlbHeader(fileUrl: URL): { magic: string; version: number; length: number; size: number } {
  const bytes = fs.readFileSync(fileUrl);
  expect(bytes.byteLength).toBeGreaterThan(20);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  return {
    magic,
    version: view.getUint32(4, true),
    length: view.getUint32(8, true),
    size: bytes.byteLength,
  };
}

interface GlbNode {
  readonly name: string;
  readonly mesh?: number;
  readonly translation?: number[];
}

interface GlbJson {
  readonly nodes: GlbNode[];
  readonly meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  readonly accessors: { min: number[]; max: number[] }[];
}

function readGlbJson(name: string): GlbJson {
  const bytes = fs.readFileSync(new URL(name, MODELS_BASE_URL));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
}

/** Local bounds of a node's mesh over all its materials [m]. */
function extent(json: GlbJson, node: GlbNode): { min: number[]; max: number[] } {
  const boxes = json.meshes[node.mesh!]!.primitives.map((p) => json.accessors[p.attributes.POSITION]!);
  const pick = (f: (...v: number[]) => number, key: 'min' | 'max') =>
    [0, 1, 2].map((i) => f(...boxes.map((b) => b[key][i]!)));
  return { min: pick(Math.min, 'min'), max: pick(Math.max, 'max') };
}

async function createHeadlessRoot() {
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
  return root;
}

describe('Gate 5.1 — Offline Draco decoders & GLB asset budgets', () => {
  it('ships all local Draco decoder files in public/draco/', () => {
    for (const name of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js']) {
      const file = new URL(name, DRACO_BASE_URL);
      expect(fs.existsSync(file), `${name} exists`).toBe(true);
      expect(fs.statSync(file).size, `${name} non-empty`).toBeGreaterThan(1024);
    }
  });

  it('keeps total suspension .glb payload valid and under 600 KB', () => {
    let totalBytes = 0;
    for (const name of SUSPENSION_GLBS) {
      const file = new URL(name, MODELS_BASE_URL);
      expect(fs.existsSync(file), `${name} exists`).toBe(true);
      const header = readGlbHeader(file);
      expect(header.magic, `${name} magic`).toBe('glTF');
      expect(header.version, `${name} glTF version`).toBe(2);
      expect(header.length, `${name} declared length`).toBe(header.size);
      totalBytes += header.size;
    }
    expect(totalBytes).toBeLessThan(600 * 1024);
  });

  it('ships no CAD bike models', () => {
    // The owner rejected the converted CAD bike: the frame and wheels stay procedural
    for (const part of ['front-triangle', 'chainstay', 'seatstay', 'rocker']) {
      expect(fs.existsSync(new URL(`bike-4bar-${part}.glb`, MODELS_BASE_URL))).toBe(false);
    }
    expect(fs.existsSync(new URL('bike-wheel.glb', MODELS_BASE_URL))).toBe(false);
  });

  it.each([
    ['fox-fork.glb', ['stanchion_air', 'dial_lsc', 'dial_hsc', 'dial_lsr', 'dial_hsr']],
    ['float-x2.glb', ['air_sleeve', 'dial_lsc', 'dial_hsc', 'dial_lsr', 'dial_hsr']],
    ['super-deluxe-coil.glb', ['preload_collar', 'bumper', 'dial_lsc', 'dial_hsc', 'dial_lsr', 'dial_hbo']],
  ])('%s has every node the app moves, each dial on its own axis', (file, nodes) => {
    const json = readGlbJson(file);
    const names = json.nodes.map((n) => n.name);
    for (const name of ['upper', 'lower', ...nodes]) {
      expect(names, name).toContain(name);
    }
    for (const dial of json.nodes.filter((n) => n.name.startsWith('dial_'))) {
      // An origin left at the model's own would swing the dial round the shock instead of turning it
      expect(Math.hypot(...(dial.translation ?? [0, 0, 0])), `${dial.name} origin`).toBeGreaterThan(0.01);
      // Round about local Y, so turning it does not make it wobble
      const { min, max } = extent(json, dial);
      expect(Math.abs(max[0]! + min[0]!), `${dial.name} centred in x`).toBeLessThan(0.0045);
      expect(Math.abs(max[2]! + min[2]!), `${dial.name} centred in z`).toBeLessThan(0.0045);
    }
  });

  it('gives the Float X2 its 25 mm CAD shaft and room for the full stroke', () => {
    const json = readGlbJson('float-x2.glb');
    const shafts = json.nodes.filter((n) => n.name.includes('Kashima'));
    expect(shafts).toHaveLength(1);
    const shaft = extent(json, shafts[0]!);
    // 25 mm scaled by 230 / 150.6, not the old 37 mm stand-in tube
    expect(shaft.max[0]! - shaft.min[0]!).toBeCloseTo(0.0382, 3);
    const can = extent(json, json.nodes.find((n) => n.name === 'x2_sleeve_EvolAirSleeve')!);
    expect(shaft.max[1]! - can.max[1]!).toBeGreaterThan(SHOCK_230X65_DIM.maxStroke_m);
  });

  it('gives the coil shock and fork room for the full stroke', () => {
    const coil = readGlbJson('super-deluxe-coil.glb');
    const body = extent(coil, coil.nodes.find((n) => n.name === 'rs_upper_RsAnodizedBlack')!);
    const bumper = extent(coil, coil.nodes.find((n) => n.name === 'bumper')!);
    expect(body.min[1]! - bumper.max[1]!).toBeGreaterThan(SHOCK_230X65_DIM.maxStroke_m - 0.0005);

    const fork = readGlbJson('fox-fork.glb');
    const crown = extent(fork, fork.nodes.find((n) => n.name === 'fork_upper_AnodizedBlack')!);
    const seals = extent(fork, fork.nodes.find((n) => n.name === 'fork_lower_WiperRubber')!);
    expect(crown.min[1]! - seals.max[1]!).toBeGreaterThan(FOX38_DIM.maxStroke_m);
  });

  it('turns dials about their own axis from their modelled tilt', () => {
    const root = new THREE.Group();
    const dial = new THREE.Group();
    dial.name = 'dial_lsc';
    dial.rotation.z = -0.8;
    root.add(dial);
    const axis = () => new THREE.Vector3(0, 1, 0).applyQuaternion(dial.quaternion);
    const pointer = () => new THREE.Vector3(1, 0, 0).applyQuaternion(dial.quaternion);
    const axis0 = axis();
    const pointer0 = pointer();

    applyDialAngles(root, { dial_lsc: 1.1, dial_missing: 2 });
    applyDialAngles(root, { dial_lsc: 1.2 });
    expect(axis().distanceTo(axis0)).toBeLessThan(1e-9);
    // Angles are absolute, not added up
    expect(pointer().angleTo(pointer0)).toBeCloseTo(1.2, 6);
  });
});

describe('Gate 5.2 — Hybrid CAD rigs fall back cleanly with 0 React commits', () => {
  it('mounts all three hybrid suspension rigs and drives 300 frames with 0 commits', async () => {
    const root = await createHeadlessRoot();
    const forkRef = createRef<ProceduralRigHandle>();
    const x2Ref = createRef<ProceduralRigHandle>();
    const coilRef = createRef<ProceduralRigHandle>();
    let commits = 0;

    await act(async () => {
      root.render(
        <Profiler
          id="hybrid-suspension"
          onRender={(_, phase) => {
            if (phase === 'update') commits += 1;
          }}
        >
          <Fox38HybridRig
            ref={forkRef}
            damperVariantId="grip2"
            volumeTokens={2}
            lscClicksOut={8}
            hscClicksOut={4}
            lsrClicksOut={6}
            hsrClicksOut={5}
          />
          <FloatX2HybridRig
            ref={x2Ref}
            volumeTokens={1}
            lscClicksOut={8}
            hscClicksOut={4}
            lsrClicksOut={8}
            hsrClicksOut={4}
          />
          <SuperDeluxeCoilHybridRig
            ref={coilRef}
            coilRate_lbIn={450}
            coilPreloadTurns={2}
            hboPosition={2}
            lscClicksOut={4}
            hscClicksOut={4}
            lsrClicksOut={10}
          />
        </Profiler>,
      );
    });

    const commitsAfterMount = commits;
    for (let i = 0; i < 300; i += 1) {
      const f = i / 300;
      forkRef.current!.applyState(0.17 * f, Math.sin(f * 20), f > 0.95);
      x2Ref.current!.applyState(0.065 * f, Math.sin(f * 20), f > 0.95);
      coilRef.current!.applyState(0.065 * f, Math.sin(f * 20), f > 0.95);
    }

    expect(commits - commitsAfterMount).toBe(0);
    await act(async () => root.unmount());
  });

  it('never culls the moving coil, whose bounds go stale as it is reshaped', async () => {
    const root = await createHeadlessRoot();
    let scene!: THREE.Scene;
    await act(async () => {
      const store = root.render(
        <SuperDeluxeCoilHybridRig
          coilRate_lbIn={450}
          coilPreloadTurns={2}
          hboPosition={2}
          lscClicksOut={4}
          hscClicksOut={4}
          lsrClicksOut={10}
        />,
      );
      scene = store.getState().scene;
    });
    expect(scene.getObjectByName('helical-coil-spring')!.frustumCulled).toBe(false);
    await act(async () => root.unmount());
  });

  it('preserves FullBikeEnduroRig group names for 29er, mullet and 27.5 fallback modes', async () => {
    for (const wheelSetup of ['29er', 'mullet', '27.5'] as const) {
      const root = await createHeadlessRoot();
      const rigRef = createRef<FullBikeRigHandle>();
      const tuning = { ...getDefaultTuningForPlatform('fox38'), wheelSetup };
      let scene!: THREE.Scene;

      await act(async () => {
        const store = root.render(<FullBikeEnduroRig ref={rigRef} {...tuning} />);
        scene = store.getState().scene;
      });

      expect(scene.getObjectByName('bike-root')).toBeDefined();
      expect(scene.getObjectByName('front-triangle')).toBeDefined();
      expect(scene.getObjectByName('chainstay-link')).toBeDefined();
      expect(scene.getObjectByName('seatstay-link')).toBeDefined();
      expect(scene.getObjectByName('rocker-link')).toBeDefined();
      expect(scene.getObjectByName('rear-shock-mount')).toBeDefined();
      expect(
        scene.getObjectByName(wheelSetup === '27.5' ? 'front-wheel-27-5' : 'front-wheel-29'),
      ).toBeDefined();
      expect(
        scene.getObjectByName(wheelSetup === '29er' ? 'rear-wheel-29' : 'rear-wheel-27-5'),
      ).toBeDefined();

      await act(async () => root.unmount());
    }
  });

  it('keeps the realistic-models switch off by default and outside every tuning', () => {
    const { realisticModels: initial, ...before } = useSimConfigStore.getState();
    expect(initial).toBe(false);

    before.setRealisticModels(true);
    const { realisticModels, ...after } = useSimConfigStore.getState();
    expect(realisticModels).toBe(true);
    expect(after).toEqual(before);
    expect(after.tuning).toBe(before.tuning);

    before.setRealisticModels(false);
  });
});
