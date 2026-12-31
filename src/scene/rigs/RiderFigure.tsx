/**
 * Plain jointed rider for the Full Bike view (M6-08). Feet stay on the pedals and hands on the
 * bars; hips and shoulders follow the solver's rider motion relative to the frame. Drawn in the
 * bike root's coordinates (origin at the bottom bracket) with zero per-frame allocations.
 */

import { forwardRef, useImperativeHandle, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { CAPRA_GRIP_MM, CAPRA_PEDALS_MM } from './capraPoses';

export interface RiderFigureHandle {
  /**
   * Rider heave [m, up] and pitch [rad, nose-up] relative to the frame. `onCapra` puts the feet
   * and hands on that model's pedals and grips.
   */
  applyPose(heave_m: number, pitch_rad: number, visible: boolean, onCapra?: boolean): void;
}

export interface RiderFigureProps {
  /** Handlebar centre in bike root coordinates. */
  readonly barCenter: readonly [number, number, number];
  /** Rider centre of mass ahead of the bottom bracket [m]: the point heave and pitch refer to. */
  readonly riderX_m: number;
}

/** Pedal spindles, outboard of the crank ends drawn by the bike. */
export const PEDALS = [
  { name: 'front', x: 0.135, y: -0.105, z: 0.11 },
  { name: 'rear', x: -0.135, y: 0.105, z: -0.11 },
] as const;
/** The Capra's level cranks and its grips, from its CAD model. */
export const CAPRA_PEDALS = [
  { name: 'front', x: CAPRA_PEDALS_MM.crank / 1000, y: 0, z: CAPRA_PEDALS_MM.halfSpacing / 1000 },
  { name: 'rear', x: -CAPRA_PEDALS_MM.crank / 1000, y: 0, z: -CAPRA_PEDALS_MM.halfSpacing / 1000 },
] as const;
export const CAPRA_GRIP_M = [CAPRA_GRIP_MM[0] / 1000, CAPRA_GRIP_MM[1] / 1000] as const;
export const HAND_HALF_SPACING_M = 0.32;

export const RIDER_LIMBS_M = { thigh: 0.45, shin: 0.45, upperArm: 0.32, forearm: 0.32 } as const;
/** Standing attack position at static sag, x/y from the bottom bracket. */
const HIP = { x: -0.1, y: 0.68, halfWidth: 0.1 };
const SHOULDER = { x: 0.24, y: 1.0, halfWidth: 0.18 };
const HEAD = { x: 0.34, y: 1.15 };
const ROTATION_Y_M = 0.75;

const UP = new THREE.Vector3(0, 1, 0);

/** Stretch a unit cylinder between two points. */
function placeSegment(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, dir: THREE.Vector3) {
  dir.subVectors(b, a);
  const length = Math.max(1e-6, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(UP, dir.divideScalar(length));
}

/** Pull `root` back until it is within `reach` of `end`. */
function keepInReach(root: THREE.Vector3, end: THREE.Vector3, reach: number) {
  const d = root.distanceTo(end);
  if (d > reach) {
    root.sub(end).multiplyScalar(reach / d).add(end);
  }
}

/** Two-link joint (knee or elbow), bent towards `pole`. */
function solveJoint(
  root: THREE.Vector3,
  end: THREE.Vector3,
  upper: number,
  lower: number,
  pole: THREE.Vector3,
  axis: THREE.Vector3,
  bend: THREE.Vector3,
  out: THREE.Vector3,
) {
  axis.subVectors(end, root);
  const d = THREE.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 1e-6, upper + lower);
  axis.normalize();
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  bend.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize();
  out.copy(root).addScaledVector(axis, along).addScaledVector(bend, off);
}

function createRiderFigure(
  barCenter: readonly [number, number, number],
  riderX_m: number,
) {
  // Translucent, so the shock and linkage behind the legs stay readable
  const see = { transparent: true, opacity: 0.55 };
  const suit = new THREE.MeshStandardMaterial({ color: '#8d99ab', metalness: 0.1, roughness: 0.75, ...see });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b333f', metalness: 0.3, roughness: 0.6, ...see });
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const box = new THREE.BoxGeometry(0.1, 0.018, 0.09);

  const group = new THREE.Group();
  group.name = 'rider-figure';

  const part = (name: string, material: THREE.Material, radius: number) => {
    const outer = new THREE.Group();
    outer.name = name;
    const mesh = new THREE.Mesh(cylinder, material);
    mesh.scale.set(radius, 1, radius);
    outer.add(mesh);
    group.add(outer);
    return outer;
  };
  const ball = (name: string, material: THREE.Material, radius: number) => {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.name = name;
    mesh.scale.setScalar(radius);
    group.add(mesh);
    return mesh;
  };

  const legs = PEDALS.map((pedal) => {
    const side = Math.sign(pedal.z);
    const plate = new THREE.Mesh(box, dark);
    plate.name = `rider-pedal-${pedal.name}`;
    plate.position.set(pedal.x, pedal.y, pedal.z);
    group.add(plate);
    return {
      side,
      plate,
      foot: new THREE.Vector3(pedal.x, pedal.y, pedal.z),
      hip: new THREE.Vector3(),
      knee: new THREE.Vector3(),
      thigh: part(`rider-thigh-${pedal.name}`, suit, 0.055),
      shin: part(`rider-shin-${pedal.name}`, suit, 0.04),
      kneeBall: ball(`rider-knee-${pedal.name}`, suit, 0.05),
      footBall: ball(`rider-foot-${pedal.name}`, dark, 0.035),
    };
  });
  const arms = ([['right', 1], ['left', -1]] as const).map(([name, side]) => ({
    side,
    hand: new THREE.Vector3(barCenter[0], barCenter[1], side * HAND_HALF_SPACING_M),
    shoulder: new THREE.Vector3(),
    elbow: new THREE.Vector3(),
    upper: part(`rider-upper-arm-${name}`, suit, 0.038),
    fore: part(`rider-forearm-${name}`, suit, 0.03),
    elbowBall: ball(`rider-elbow-${name}`, suit, 0.035),
    handBall: ball(`rider-hand-${name}`, dark, 0.028),
  }));
  const torso = part('rider-torso', suit, 0.1);
  const hips = part('rider-hips', suit, 0.07);
  const shoulders = part('rider-shoulders', suit, 0.06);
  const head = ball('rider-head', dark, 0.11);

  const hip = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const neck = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const pole = new THREE.Vector3();

  const posed = (out: THREE.Vector3, x: number, y: number, heave: number, pitch: number) => {
    const dx = x - riderX_m;
    const dy = y - ROTATION_Y_M;
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    return out.set(riderX_m + c * dx - s * dy, ROTATION_Y_M + heave + s * dx + c * dy, 0);
  };

  let onCapraNow = false;
  const applyPose = (heave_m: number, pitch_rad: number, visible: boolean, onCapra = false) => {
    group.visible = visible;
    if (!visible) return;
    if (onCapra !== onCapraNow) {
      onCapraNow = onCapra;
      for (let i = 0; i < legs.length; i++) {
        const pedal = (onCapra ? CAPRA_PEDALS : PEDALS)[i]!;
        legs[i]!.foot.set(pedal.x, pedal.y, pedal.z);
        legs[i]!.plate.position.copy(legs[i]!.foot);
      }
      for (const arm of arms) {
        arm.hand.x = onCapra ? CAPRA_GRIP_M[0] : barCenter[0];
        arm.hand.y = onCapra ? CAPRA_GRIP_M[1] : barCenter[1];
      }
    }
    posed(hip, HIP.x, HIP.y, heave_m, pitch_rad);
    posed(shoulder, SHOULDER.x, SHOULDER.y, heave_m, pitch_rad);
    posed(neck, HEAD.x, HEAD.y, heave_m, pitch_rad).sub(shoulder);

    // The hips are one point shared by both legs: project onto each foot's reach in turn
    const legReach = RIDER_LIMBS_M.thigh + RIDER_LIMBS_M.shin - 1e-4;
    for (let i = 0; i < 4; i++) {
      for (const leg of legs) {
        offset.set(0, 0, leg.side * HIP.halfWidth);
        hip.add(offset);
        keepInReach(hip, leg.foot, legReach);
        hip.sub(offset);
      }
    }
    const armReach = RIDER_LIMBS_M.upperArm + RIDER_LIMBS_M.forearm - 1e-4;
    for (const arm of arms) {
      offset.set(0, 0, arm.side * SHOULDER.halfWidth);
      shoulder.add(offset);
      keepInReach(shoulder, arm.hand, armReach);
      shoulder.sub(offset);
    }

    for (const leg of legs) {
      leg.hip.copy(hip).setZ(leg.side * HIP.halfWidth);
      pole.set(1, 0.2, 0);
      solveJoint(leg.hip, leg.foot, RIDER_LIMBS_M.thigh, RIDER_LIMBS_M.shin, pole, axis, bend, leg.knee);
      placeSegment(leg.thigh, leg.hip, leg.knee, dir);
      placeSegment(leg.shin, leg.knee, leg.foot, dir);
      leg.kneeBall.position.copy(leg.knee);
      leg.footBall.position.copy(leg.foot);
    }
    for (const arm of arms) {
      arm.shoulder.copy(shoulder).setZ(arm.side * SHOULDER.halfWidth);
      pole.set(-0.4, -0.5, arm.side);
      solveJoint(arm.shoulder, arm.hand, RIDER_LIMBS_M.upperArm, RIDER_LIMBS_M.forearm, pole, axis, bend, arm.elbow);
      placeSegment(arm.upper, arm.shoulder, arm.elbow, dir);
      placeSegment(arm.fore, arm.elbow, arm.hand, dir);
      arm.elbowBall.position.copy(arm.elbow);
      arm.handBall.position.copy(arm.hand);
    }
    placeSegment(torso, hip, shoulder, dir);
    placeSegment(hips, legs[0]!.hip, legs[1]!.hip, dir);
    placeSegment(shoulders, arms[0]!.shoulder, arms[1]!.shoulder, dir);
    head.position.copy(shoulder).add(neck);
  };
  applyPose(0, 0, true);

  return {
    group,
    applyPose,
    dispose() {
      for (const r of [suit, dark, cylinder, sphere, box]) r.dispose();
    },
  };
}

export const RiderFigure = forwardRef<RiderFigureHandle, RiderFigureProps>(function RiderFigure(
  { barCenter, riderX_m },
  ref,
) {
  const [barX, barY, barZ] = barCenter;
  const figure = useMemo(
    () => createRiderFigure([barX, barY, barZ], riderX_m),
    [barX, barY, barZ, riderX_m],
  );
  useImperativeHandle(ref, () => figure, [figure]);
  useEffect(() => () => figure.dispose(), [figure]);
  return <primitive object={figure.group} />;
});
