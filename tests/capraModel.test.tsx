/** Experimental Capra model: pose maths and the switch that shows it. */

import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber';
import { act, createRef } from 'react';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { FullBikeEnduroRig, type FullBikeRigHandle } from '../src/scene';
import {
  type CapraPartPose,
  createCapraPose,
  solveCapraPose,
} from '../src/scene/rigs/capraKinematics';
import { CAPRA_PIVOTS, CAPRA_POSES } from '../src/scene/rigs/capraPoses';
import { useSimConfigStore } from '../src/store/useSimConfigStore';

extend(THREE as any);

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
