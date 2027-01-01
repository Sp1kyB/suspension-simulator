/**
 * T-06 X-ray view: see-through fork and shock bodies. A view switch only, which must put every
 * material back as it was and keep the live state of the rigs (bottom-out glow, stroke).
 */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef, Profiler } from 'react';
import { createRoot as createDomRoot } from 'react-dom/client';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { SceneContent } from '../src/scene/SimViewportCanvas';
import { setGroupOpacity } from '../src/scene/rigs/CadSuspensionRigs';
import { FloatX2ProceduralRig } from '../src/scene/rigs/FloatX2ProceduralRig';
import { Fox38ProceduralRig } from '../src/scene/rigs/Fox38ProceduralRig';
import { FullBikeEnduroRig } from '../src/scene/rigs/FullBikeEnduroRig';
import type { ProceduralRigHandle } from '../src/scene/rigs/rigTypes';
import { SuperDeluxeCoilRig } from '../src/scene/rigs/SuperDeluxeCoilRig';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { DashboardLayout } from '../src/ui/DashboardLayout';
import { installMinimalDomShim } from './helpers/minimalDomShim';

// The dashboard's charts need a real canvas; only its view controls matter here
vi.mock('uplot', () => ({
  default: class {
    static pxRatio = 1;
    bbox = { left: 0, top: 0, width: 360, height: 140 };
    ctx = new Proxy({}, { get: () => () => {} });
    scales = { x: { min: 0, max: 1 }, y: { min: 0, max: 1 } };
    valToPos() {
      return 0;
    }
    setData() {}
    setSize() {}
    redraw() {}
    destroy() {}
  },
}));

extend(THREE as any);

async function createHeadlessRoot() {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const listeners = { addEventListener() {}, removeEventListener() {} };
  const canvas: any = { width: 1, height: 1, style: {}, ownerDocument: listeners, ...listeners };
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
  const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as HTMLCanvasElement);
  await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
  return root;
}

/** Every mesh's material and draw order, as the renderer would see them. */
function looks(scene: THREE.Object3D) {
  const out: { material: THREE.Material; see: boolean; order: number }[] = [];
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      const material = node.material as THREE.Material;
      out.push({ material, see: material.transparent, order: node.renderOrder });
    }
  });
  return out;
}

const seeThrough = (scene: THREE.Object3D, under: string): number =>
  looks(scene.getObjectByName(under)!).filter((l) => l.see).length;

describe('setGroupOpacity', () => {
  it('puts back exactly what each material had, including one already see-through', () => {
    const solid = new THREE.MeshStandardMaterial();
    const glass = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.6, depthWrite: false });
    const group = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), solid);
    const b = new THREE.Mesh(new THREE.BoxGeometry(), glass);
    b.renderOrder = 5;
    group.add(a, b);

    setGroupOpacity(group, false);
    expect([solid.version, glass.version]).toEqual([0, 0]);

    // Applied twice, so a repeat must not save the see-through state as the original
    setGroupOpacity(group, true, 0.28);
    setGroupOpacity(group, true, 0.28);
    expect([solid.transparent, solid.opacity, solid.depthWrite, a.renderOrder]).toEqual([true, 0.28, false, 2]);

    setGroupOpacity(group, false);
    expect([solid.transparent, solid.opacity, solid.depthWrite, a.renderOrder]).toEqual([false, 1, true, 0]);
    expect([glass.transparent, glass.opacity, glass.depthWrite, b.renderOrder]).toEqual([true, 0.6, false, 5]);
    expect(a.material).toBe(solid);
  });
});

describe('X-ray on the procedural rigs', () => {
  const dials = { lscClicksOut: 8, hscClicksOut: 4, lsrClicksOut: 8 };
  const cases = [
    {
      name: 'fork',
      render: (ref: React.Ref<ProceduralRigHandle>, cutaway: boolean) => (
        <Fox38ProceduralRig ref={ref} damperVariantId="grip2" volumeTokens={3} hsrClicksOut={4} {...dials} cutaway={cutaway} />
      ),
    },
    {
      name: 'Float X2',
      render: (ref: React.Ref<ProceduralRigHandle>, cutaway: boolean) => (
        <FloatX2ProceduralRig ref={ref} volumeTokens={3} hsrClicksOut={4} {...dials} cutaway={cutaway} />
      ),
    },
    {
      name: 'coil',
      render: (ref: React.Ref<ProceduralRigHandle>, cutaway: boolean) => (
        <SuperDeluxeCoilRig ref={ref} coilRate_lbIn={450} coilPreloadTurns={2} hboPosition={2} {...dials} cutaway={cutaway} />
      ),
    },
  ];

  it.each(cases)('$name: sees through, then restores, keeping glow and stroke', async ({ render }) => {
    const root = await createHeadlessRoot();
    const ref = createRef<ProceduralRigHandle>();
    let scene!: THREE.Scene;
    await act(async () => {
      scene = root.render(render(ref, false)).getState().scene;
    });
    // Bottomed out before the switch is touched, as a paused run can be
    ref.current!.applyState(0.06, 0, true);
    const glow = () =>
      looks(scene).filter((l) => (l.material as THREE.MeshStandardMaterial).emissiveIntensity > 1).length;
    const positions = () => {
      const out: number[] = [];
      scene.traverse((node) => out.push(node.position.y));
      return out;
    };
    const before = looks(scene);
    const posed = positions();
    expect(glow()).toBeGreaterThan(0);

    await act(async () => void root.render(render(ref, true)));
    expect(looks(scene).filter((l) => l.see).length).toBeGreaterThan(before.filter((l) => l.see).length);
    expect(glow()).toBeGreaterThan(0);
    expect(positions()).toEqual(posed);

    await act(async () => void root.render(render(ref, false)));
    const after = looks(scene);
    expect(after).toEqual(before);
    after.forEach((l, i) => expect(l.material).toBe(before[i]!.material));
    expect(glow()).toBeGreaterThan(0);
    await act(async () => root.unmount());
  });
});

describe('X-ray in the views', () => {
  it('reaches both ends of the full bike, whichever is selected, coil included', async () => {
    for (const platformId of ['fox38', 'floatX2', 'superDeluxeCoil'] as const) {
      const root = await createHeadlessRoot();
      const tuning = getDefaultTuningForPlatform(platformId);
      let scene!: THREE.Scene;
      await act(async () => {
        scene = root.render(<FullBikeEnduroRig {...tuning} cutaway />).getState().scene;
      });
      expect(seeThrough(scene, 'fox38-procedural-rig'), `fork, ${platformId}`).toBeGreaterThan(0);
      expect(seeThrough(scene, 'rear-shock-mount'), `shock, ${platformId}`).toBeGreaterThan(0);
      await act(async () => root.unmount());
    }
  });

  it('follows the store switch in the isolated view without recomputing or moving the camera', async () => {
    const initial = useSimConfigStore.getState();
    expect(initial.xray).toBe(false);
    initial.setViewportMode('isolated');
    initial.setPlatform('superDeluxeCoil');
    const root = await createHeadlessRoot();
    let commits = 0;
    let store!: ReturnType<typeof root.render>;
    await act(async () => {
      store = root.render(
        <Profiler id="xray" onRender={() => (commits += 1)}>
          <SceneContent driveClock={false} />
        </Profiler>,
      );
    });
    const { scene, camera, advance } = store.getState();
    await act(async () => advance(0.016));
    const cameraAt = camera.position.toArray();
    const { xray, ...before } = useSimConfigStore.getState();
    expect(seeThrough(scene, 'super-deluxe-coil-rig')).toBe(0);

    await act(async () => before.setXray(true));
    const { xray: on, ...after } = useSimConfigStore.getState();
    expect([xray, on]).toEqual([false, true]);
    expect(after).toEqual(before);
    expect(after.tuning).toBe(before.tuning);
    expect(seeThrough(scene, 'super-deluxe-coil-rig')).toBeGreaterThan(0);

    const settled = commits;
    for (let i = 2; i < 120; i += 1) {
      await act(async () => advance(i * 0.016));
    }
    expect(commits).toBe(settled);
    expect(camera.position.toArray()).toEqual(cameraAt);

    await act(async () => root.unmount());
    useSimConfigStore.setState(initial, true);
  });

  it('has a pressed-state X-ray button in the view controls', () => {
    const restoreDom = installMinimalDomShim();
    const initial = useSimConfigStore.getState();
    const container: any = document.createElement('div');
    const root = createDomRoot(container);
    act(() => root.render(<DashboardLayout viewportSlot={null} onTriggerDrop={() => {}} />));
    const find = (node: any): any =>
      node.tagName === 'BUTTON' && node.textContent === 'X-ray'
        ? node
        : Array.from(node.childNodes as any[]).map(find).find(Boolean);
    const button = find(container);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    act(() => useSimConfigStore.getState().setXray(true));
    expect(button.getAttribute('aria-pressed')).toBe('true');
    act(() => root.unmount());
    useSimConfigStore.setState(initial, true);
    restoreDom();
  });
});
