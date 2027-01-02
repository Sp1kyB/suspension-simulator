/** Experimental Capra model: pose maths and the switch that shows it. */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { FullBikeEnduroRig, type FullBikeRigHandle } from '../src/scene';
import {
  CAPRA_FORK_MOUNT,
  CAPRA_MAX_STROKE_MM,
  CAPRA_PARTS,
  CAPRA_SHOCK_MOUNT,
  type CapraPartPose,
  createCapraPose,
  setCapraHoseMatrix,
  solveCapraPose,
} from '../src/scene/rigs/capraKinematics';
import {
  CAPRA_HOSE_MM,
  CAPRA_PIVOTS,
  CAPRA_POSES,
  CAPRA_TYRE_RADIUS_MM,
} from '../src/scene/rigs/capraPoses';
import { FOX38_DIM, SHOCK_230X65_DIM } from '../src/scene/rigs/rigTypes';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { playbackController } from '../src/telemetry/playbackController';

extend(THREE as any);

// Stand-ins for the .glb files, which only a browser can load. Unused until a test fakes one.
const glb = vi.hoisted(() => ({
  requested: [] as string[],
  load: (_url: string): unknown => {
    throw new Error('no model in this test');
  },
}));
vi.mock('@react-three/drei', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGLTF: Object.assign(
    (url: string) => {
      glb.requested.push(url.split('/').pop()!);
      return glb.load(url);
    },
    { preload: () => undefined },
  ),
}));

type Point = readonly [number, number];
const { main: M, horst0: H0, rockerSeatstay0: S0, rockerFrame: R } = CAPRA_PIVOTS;
const { shockUpper0: U0, shockLower: F, axle0: A0 } = CAPRA_PIVOTS;

const move = ({ x, y, angle }: CapraPartPose, p: Point): Point => [
  Math.cos(angle) * p[0] - Math.sin(angle) * p[1] + x,
  Math.sin(angle) * p[0] + Math.cos(angle) * p[1] + y,
];
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const FULL_STROKE_MM = CAPRA_POSES[CAPRA_POSES.length - 1]![0];
const STROKES = Array.from({ length: 201 }, (_, i) => (FULL_STROKE_MM * i) / 200);

describe('Capra pose maths', () => {
  it('leaves every part where it was modelled at zero stroke', () => {
    for (const part of Object.values(solveCapraPose(0, 0, createCapraPose()))) {
      expect(Math.hypot(part.x, part.y, part.angle)).toBeLessThan(1e-6);
    }
  });

  it('keeps the links their length and joined over the whole stroke', () => {
    const pose = createCapraPose();
    for (const stroke of STROKES) {
      solveCapraPose(stroke, 0, pose);
      const horst = move(pose.chainstay, H0);
      const rockerEye = move(pose.rocker, S0);
      // Chainstay and rocker turn about frame pivots; both must still meet the seatstay
      expect(dist(horst, move(pose.seatstay, H0)), `H at ${stroke}`).toBeLessThan(0.05);
      expect(dist(rockerEye, move(pose.seatstay, S0)), `S at ${stroke}`).toBeLessThan(0.05);
      expect(Math.abs(dist(horst, M) - dist(H0, M))).toBeLessThan(0.05);
      expect(Math.abs(dist(rockerEye, horst) - dist(S0, H0))).toBeLessThan(0.05);
      expect(Math.abs(dist(rockerEye, R) - dist(S0, R))).toBeLessThan(0.05);
      // The axle and upper shock eye ride on the seatstay
      expect(dist(move(pose.rearWheel, A0), move(pose.seatstay, A0))).toBeLessThan(1e-6);
      expect(dist(move(pose.derailleur, A0), move(pose.seatstay, A0))).toBeLessThan(1e-6);
      expect(dist(move(pose.clevis, U0), move(pose.seatstay, U0))).toBeLessThan(1e-6);
    }
  });

  it('keeps the clevis and shock shaft in line with the lower mount', () => {
    const pose = createCapraPose();
    const mid: Point = [(U0[0] + F[0]) / 2, (U0[1] + F[1]) / 2];
    for (const stroke of STROKES) {
      solveCapraPose(stroke, 0, pose);
      const eye = move(pose.clevis, U0);
      const shaft = move(pose.clevis, mid);
      const cross =
        (eye[0] - F[0]) * (shaft[1] - F[1]) - (eye[1] - F[1]) * (shaft[0] - F[0]);
      expect(Math.abs(cross) / dist(eye, F), `stroke ${stroke}`).toBeLessThan(1e-6);
      expect(dist(move(pose.shockBody, F), F)).toBeLessThan(1e-6);
      // Eye to eye shortens by the stroke the table is keyed on
      expect(Math.abs(dist(U0, F) - dist(eye, F) - stroke)).toBeLessThan(0.1);
    }
  });

  it('raises the rear axle about 170 mm at full stroke and clamps beyond the table', () => {
    const rise = (stroke: number) => solveCapraPose(stroke, 0, createCapraPose()).rearWheel.y;
    expect(rise(FULL_STROKE_MM)).toBeGreaterThan(165);
    expect(rise(FULL_STROKE_MM)).toBeLessThan(175);
    expect(rise(FULL_STROKE_MM + 20)).toBeCloseTo(rise(FULL_STROKE_MM), 9);
    expect(rise(-5)).toBeCloseTo(0, 9);
  });

  it('slides the fork lowers and front wheel up the fork axis by the front stroke', () => {
    const pose = solveCapraPose(0, 100, createCapraPose());
    for (const part of [pose.forkLower, pose.frontWheel]) {
      expect(Math.hypot(part.x, part.y)).toBeCloseTo(100, 3);
      expect(part.x).toBeLessThan(0);
      expect(part.y).toBeGreaterThan(0);
      expect(part.angle).toBe(0);
    }
  });
});

describe('Capra model switch', () => {
  it('is off by default and outside every tuning', () => {
    const { capraModel: initial, ...before } = useSimConfigStore.getState();
    expect(initial).toBe(false);

    before.setCapraModel(true);
    const { capraModel, ...after } = useSimConfigStore.getState();
    expect(capraModel).toBe(true);
    expect(after).toEqual(before);

    before.setCapraModel(false);
  });

  it('keeps the existing bike on screen when off, and when the model cannot load', async () => {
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

    for (const enabled of [false, true]) {
      useSimConfigStore.getState().setCapraModel(enabled);
      const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas as HTMLCanvasElement);
      await root.configure({ gl, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
      let scene!: THREE.Scene;
      await act(async () => {
        const store = root.render(
          <FullBikeEnduroRig ref={createRef<FullBikeRigHandle>()} {...getDefaultTuningForPlatform('fox38')} />,
        );
        scene = store.getState().scene;
      });

      expect(scene.getObjectByName('capra-bike')).toBeUndefined();
      expect(scene.getObjectByName('procedural-bike')!.visible).toBe(true);
      await act(async () => root.unmount());
    }
    useSimConfigStore.getState().setCapraModel(false);
  });
});

describe('Capra CAD fork and shock', () => {
  /** The clevis eye at rest: on the line to the seatstay pivot, a 60.8 mm clevis short of it. */
  const reach = 1 - 60.8 / dist(U0, F);
  const E0: Point = [F[0] + (U0[0] - F[0]) * reach, F[1] + (U0[1] - F[1]) * reach];
  const A_FRONT = CAPRA_PIVOTS.frontAxle0;
  const SIMPLE = ['simpleForkUpper', 'simpleForkLower', 'simpleShockBody', 'simpleShockShaft'];

  function named(name: string, at: readonly [number, number] = [0, 0]): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(at[0], at[1], 0);
    return group;
  }

  /** A model with the nodes the app looks for, and a marker on each point that has to meet. */
  function fakeModel(url: string): { scene: THREE.Group } {
    const scene = new THREE.Group();
    if (url.endsWith('capra-mx-m.glb')) {
      for (const name of [...CAPRA_PARTS, ...SIMPLE]) {
        scene.add(named(name));
      }
      scene.getObjectByName('clevis')!.add(named('clevis-eye', [E0[0] / 1000, E0[1] / 1000]));
      scene.getObjectByName('frontWheel')!.add(named('hub', [A_FRONT[0] / 1000, A_FRONT[1] / 1000]));
      // The rear rim and tyre, and the lowest point of each tyre as modelled
      const [ax, ay] = CAPRA_PIVOTS.axle0;
      const rim = named('rearRim');
      rim.add(
        named('rim-axle', [ax / 1000, ay / 1000]),
        named('rear-contact', [ax / 1000, (ay - CAPRA_TYRE_RADIUS_MM.rear) / 1000]),
      );
      scene.getObjectByName('rearWheel')!.add(rim);
      scene
        .getObjectByName('frontWheel')!
        .add(named('front-contact', [A_FRONT[0] / 1000, (A_FRONT[1] - CAPRA_TYRE_RADIUS_MM.front) / 1000]));
    } else {
      const lower = named('lower');
      lower.add(
        url.endsWith('fox-fork.glb')
          ? named('dropout', [FOX38_DIM.axleOffset_m, -FOX38_DIM.axleToCrown0_m])
          : named('lower-eye', [0, -SHOCK_230X65_DIM.eyeToEye0_m]),
      );
      scene.add(lower);
    }
    return { scene };
  }

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('window', globalThis);
    glb.requested.length = 0;
    glb.load = fakeModel;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useSimConfigStore.getState().setCapraModel(false);
  });

  async function mount(
    platformId: 'fox38' | 'floatX2' | 'superDeluxeCoil',
    capra = true,
    wheelSetup: '29er' | 'mullet' | '27.5' = 'mullet',
  ) {
    useSimConfigStore.getState().setCapraModel(capra);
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
    const ref = createRef<FullBikeRigHandle>();
    let scene!: THREE.Scene;
    await act(async () => {
      scene = root
        .render(
          <FullBikeEnduroRig
            ref={ref}
            {...getDefaultTuningForPlatform(platformId)}
            wheelSetup={wheelSetup}
          />,
        )
        .getState().scene;
    });
    const drive = (
      rearStroke_m: number,
      frontStroke_m: number,
      chassisPitch_rad = 0.1,
      frontWheel_rad = 0,
      rearWheel_rad = 0,
    ) => {
      const frame = playbackController.getFrameView();
      Object.assign(frame.bikePose, {
        rearStroke_m,
        frontStroke_m,
        chassisHeave_m: 0.2,
        chassisPitch_rad,
      });
      Object.assign(frame.wheelAngles, {
        front_rad: frontWheel_rad,
        rear_rad: rearWheel_rad,
      });
      ref.current!.applyPose(frame);
      scene.updateMatrixWorld(true);
    };
    const at = (parent: string, name: string) =>
      scene.getObjectByName(parent)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
    const visible = (name: string) => scene.getObjectByName(name)!.visible;
    return { scene, drive, at, visible, unmount: () => act(async () => root.unmount()) };
  }

  it('keeps the CAD lower eye on the clevis and the CAD axle in the front hub', async () => {
    const bike = await mount('floatX2');
    expect(SIMPLE.map(bike.visible)).toEqual([false, false, false, false]);
    for (let i = 0; i <= 100; i += 1) {
      // Past the pose table's end too, where the shock and the linkage must both stop
      const rear = ((CAPRA_MAX_STROKE_MM + 4) * i) / 100 / 1000;
      bike.drive(rear, (FOX38_DIM.maxStroke_m * i) / 100);
      const eyeGap = bike.at('capra-shock-mount', 'lower-eye').distanceTo(bike.at('capra-bike', 'clevis-eye'));
      const axleGap = bike.at('capra-fork-mount', 'dropout').distanceTo(bike.at('capra-bike', 'hub'));
      expect(eyeGap, `shock at step ${i}`).toBeLessThan(0.0005);
      expect(axleGap, `fork at step ${i}`).toBeLessThan(0.0005);
    }
    await bike.unmount();
  });

  it.each([
    ['29er', 376],
    ['mullet', 358],
    ['27.5', 358],
  ] as const)('fits the %s wheelset and keeps both tyres on the ground (#130, T-11)', async (setup, radius) => {
    const bike = await mount('floatX2', true, setup);
    bike.drive(0, 0, 0);
    const rear = bike.at('capra-bike', 'rear-contact');
    expect(rear.distanceTo(bike.at('capra-bike', 'rim-axle'))).toBeCloseTo(radius / 1000, 6);
    // Flat ground at the chassis heave of 0.2 m
    expect(rear.y).toBeCloseTo(0.2, 3);
    expect(bike.at('capra-bike', 'front-contact').y).toBeCloseTo(0.2, 3);
    await bike.unmount();
  });

  it('spins Capra front and rear wheels about their axles without displacing either axle (T-10)', async () => {
    const bike = await mount('floatX2', true, 'mullet');
    bike.drive(0, 0, 0, 0, 0);
    const frontHub0 = bike.at('capra-bike', 'hub');
    const rearAxle0 = bike.at('capra-bike', 'rim-axle');

    bike.drive(0, 0, 0, 1.25, 2.1);
    const frontWheel = bike.scene.getObjectByName('capra-bike')!.getObjectByName('frontWheel')!;
    const rearWheel = bike.scene.getObjectByName('capra-bike')!.getObjectByName('rearWheel')!;
    expect(frontWheel.rotation.z).toBeCloseTo(-1.25, 6);
    expect(rearWheel.rotation.z).toBeCloseTo(-2.1, 6);
    expect(bike.at('capra-bike', 'hub').distanceTo(frontHub0)).toBeLessThan(1e-5);
    expect(bike.at('capra-bike', 'rim-axle').distanceTo(rearAxle0)).toBeLessThan(1e-5);
    await bike.unmount();
  });

  it.each(['29er', 'mullet', '27.5'] as const)(
    'keeps the rider\'s feet on the Capra pedals, %s (#124)',
    async (setup) => {
      const bike = await mount('floatX2', true, setup);
      for (const stroke of [0, 0.03]) {
        bike.drive(stroke, stroke);
        const root = bike.scene.getObjectByName('capra-bike')!;
        // Level cranks, 170 mm each way, platforms 150 mm out (build_capra.py)
        for (const [foot, side] of [['front', 1], ['rear', -1]] as const) {
          const pedal = root.localToWorld(new THREE.Vector3(side * 0.17, 0, side * 0.15));
          const at = bike.scene.getObjectByName(`rider-foot-${foot}`)!.getWorldPosition(new THREE.Vector3());
          expect(at.distanceTo(pedal), foot).toBeLessThan(0.001);
        }
      }
      await bike.unmount();
    },
  );

  it('stretches the brake hose from the crown to the moving caliper (#136)', () => {
    const [ux, uy] = [-Math.cos((64 * Math.PI) / 180), Math.sin((64 * Math.PI) / 180)];
    for (const stroke of [0, 0.05, FOX38_DIM.maxStroke_m]) {
      const matrix = new THREE.Matrix4();
      setCapraHoseMatrix(matrix.elements, stroke);
      const moved = (along_mm: number) => {
        const rest = new THREE.Vector3(ux * along_mm, uy * along_mm, 0).divideScalar(1000);
        return rest.clone().applyMatrix4(matrix).sub(rest);
      };
      expect(moved(CAPRA_HOSE_MM.top).length()).toBeLessThan(1e-4);
      expect(moved(CAPRA_HOSE_MM.bottom).distanceTo(new THREE.Vector3(ux, uy, 0).multiplyScalar(stroke))).toBeLessThan(1e-4);
    }
  });

  it('puts the fork crown on the steerer axis at the foot of the head tube', () => {
    // HT_TOP (reach, stack), 64 degrees and 110 mm of head tube, as in build_capra.py
    const down: Point = [Math.cos((64 * Math.PI) / 180), -Math.sin((64 * Math.PI) / 180)];
    const foot: Point = [444 + 110 * down[0], 636 + 110 * down[1]];
    expect(dist([CAPRA_FORK_MOUNT.x, CAPRA_FORK_MOUNT.y], foot)).toBeLessThan(4);
    expect(CAPRA_SHOCK_MOUNT).toMatchObject({ x: F[0], y: F[1] });
  });

  it.each([
    ['floatX2', 'float-x2.glb'],
    ['superDeluxeCoil', 'super-deluxe-coil.glb'],
    ['fox38', 'float-x2.glb'],
  ] as const)('loads only the fork and the fitted shock (%s)', async (platformId, shock) => {
    const bike = await mount(platformId);
    expect(useSimConfigStore.getState().realisticModels).toBe(false);
    expect([...new Set(glb.requested)].sort()).toEqual(['capra-mx-m.glb', shock, 'fox-fork.glb'].sort());
    await bike.unmount();
  });

  it.each([
    ['still loading', () => new Promise(() => {})],
    ['failed', () => new Error('404')],
  ])('keeps the plain fork and shock while the CAD ones are %s', async (_, thrown) => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    glb.load = (url) => {
      if (url.endsWith('capra-mx-m.glb')) {
        return fakeModel(url);
      }
      throw thrown();
    };
    const bike = await mount('floatX2');
    expect(SIMPLE.map(bike.visible)).toEqual([true, true, true, true]);
    expect(bike.scene.getObjectByName('capra-shock-mount')!.children[0]!.children).toHaveLength(0);
    expect(bike.scene.getObjectByName('capra-fork-mount')!.children).toHaveLength(0);
    await bike.unmount();
    silence.mockRestore();
  });

  it('requests no file at all with the switch off', async () => {
    const bike = await mount('floatX2', false);
    expect(glb.requested).toEqual([]);
    expect(bike.visible('procedural-bike')).toBe(true);
    await bike.unmount();
  });
});

describe('Capra model file', () => {
  it('keeps every replaceable part in its own node, apart from what must stay', () => {
    interface NodeFs {
      readFileSync(url: URL): Uint8Array;
    }
    const fs = (
      globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): NodeFs } }
    ).process.getBuiltinModule('node:fs');
    const bytes = fs.readFileSync(new URL('../public/models/capra-mx-m.glb', import.meta.url));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const { nodes, meshes, accessors } = JSON.parse(
      new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))),
    ) as {
      nodes: { name: string; children?: number[]; mesh?: number }[];
      meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      accessors: { min: number[]; max: number[] }[];
    };
    const bounds = (name: string) => {
      const mesh = meshes[nodes.find((n) => n.name === name)!.mesh!]!;
      const { min, max } = accessors[mesh.primitives[0]!.attributes.POSITION]!;
      return new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
    };
    const childNames = (name: string) =>
      nodes.find((n) => n.name === name)!.children!.map((i) => nodes[i]!.name);

    expect(childNames('forkLower')).toContain('simpleForkLower');
    expect(childNames('shockBody')).toContain('simpleShockBody');
    expect(childNames('clevis')).toContain('simpleShockShaft');
    // The brake caliper and the clevis yoke stay on screen beside the CAD parts
    expect(childNames('forkLower')).toContain('forkLower_0');
    expect(childNames('clevis')).toContain('clevis_0');
    expect(nodes.map((n) => n.name)).toContain('simpleForkUpper');
    // The 29er rear wheel is this node scaled up
    expect(childNames('rearWheel')).toContain('rearRim');

    // #136: the caliper body sits wholly behind the left fork leg, whose back face is 22 mm behind
    // the CAD fork's axis, and astride the rotor; the hose reaches it
    const caliper = bounds('forkLower_0');
    const centre = caliper.getCenter(new THREE.Vector3());
    const ahead =
      (centre.x * 1000 - CAPRA_FORK_MOUNT.x) * Math.cos(CAPRA_FORK_MOUNT.angle) +
      (centre.y * 1000 - CAPRA_FORK_MOUNT.y) * Math.sin(CAPRA_FORK_MOUNT.angle);
    expect(ahead).toBeLessThan(-22 - 17);
    expect(bounds('frontHose_0').intersectsBox(caliper)).toBe(true);
  });
});
