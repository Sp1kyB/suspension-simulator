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
  CAD_WHEEL_BASE_RADIUS_M,
  FloatX2HybridRig,
  Fox38HybridRig,
  FullBikeEnduroRig,
  type FullBikeRigHandle,
  type ProceduralRigHandle,
  SuperDeluxeCoilHybridRig,
} from '../src/scene';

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

const BIKE_GLBS = [
  'bike-4bar-front-triangle.glb',
  'bike-4bar-chainstay.glb',
  'bike-4bar-seatstay.glb',
  'bike-4bar-rocker.glb',
  'bike-wheel.glb',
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

  it('keeps total modular bike + wheel .glb payload valid and under 1.5 MB', () => {
    let totalBytes = 0;
    for (const name of BIKE_GLBS) {
      const file = new URL(name, MODELS_BASE_URL);
      expect(fs.existsSync(file), `${name} exists`).toBe(true);
      const header = readGlbHeader(file);
      expect(header.magic, `${name} magic`).toBe('glTF');
      expect(header.version, `${name} glTF version`).toBe(2);
      expect(header.length, `${name} declared length`).toBe(header.size);
      totalBytes += header.size;
    }
    expect(totalBytes).toBeLessThan(1.5 * 1024 * 1024);
    expect(CAD_WHEEL_BASE_RADIUS_M).toBe(0.372);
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

  it('preserves FullBikeEnduroRig group names for both 29er and mullet fallback modes', async () => {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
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
      expect(scene.getObjectByName('front-wheel-29')).toBeDefined();
      expect(
        scene.getObjectByName(wheelSetup === 'mullet' ? 'rear-wheel-27-5' : 'rear-wheel-29'),
      ).toBeDefined();

      await act(async () => root.unmount());
    }
  });
});
