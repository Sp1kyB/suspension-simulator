/// <reference types="vite/client" />
/**
 * Experimental Horst-link bike: the basic bike's own geometry with a modelled frame and parts.
 * Each part sits in the rig group that already moves it, so the linkage is the simulated one.
 * Until the .glb has loaded, or if loading fails, every slot shows the basic part it stands in for.
 */

import { useGLTF } from '@react-three/drei';
import { type ReactNode, type Ref, Suspense, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canLoadBrowserGlb, DRACO_DECODER_PATH, RigErrorBoundary } from './CadSuspensionRigs';
import { PEDALS } from './RiderFigure';

const HORST_GLB = `${import.meta.env.BASE_URL}models/horst-bike.glb`;

export type HorstPartName =
  | 'frame'
  | 'chain'
  | 'chainstay'
  | 'seatstay29er'
  | 'seatstayMullet'
  | 'rocker'
  | 'rearWheel'
  | 'rearTyre'
  | 'frontWheel'
  | 'brakeHose';

/** Where scripts/horst-cad/export_app.py puts things, in metres from the bottom bracket. */
export const HORST_DIM = {
  /** The frame fits a fork whose axle is here, whichever rear wheel is fitted. */
  frontAxleX_m: 0.826,
  /** Middle of the bar, level with the grips. */
  gripCentre: [0.442, 0.731, 0] as const,
  tyreRadius_m: 0.3705,
  /** Rear axle the chain was modelled at. */
  chainAxle: [-0.44, 0.028] as const,
  /** Bar end of the front brake hose, and its drop along the fork to the caliper. */
  hoseTop: [0.512, 0.7293, 0] as const,
  hoseLength_m: 0.6355,
} as const;

/** Fetches the model. Called only once the switch is on. */
export function preloadHorstModel(): void {
  if (canLoadBrowserGlb()) {
    useGLTF.preload(HORST_GLB, DRACO_DECODER_PATH);
  }
}

/**
 * Shears the chain's two free runs so the front stays on the chainring and the back follows the axle.
 * `matrix` maps x to x + k * dx and y to y + k * dy, where k runs from 0 at the crank to 1 at the axle.
 */
export function setChainMatrix(matrix: THREE.Matrix4, axleX_m: number, axleY_m: number): void {
  const [x0, y0] = HORST_DIM.chainAxle;
  const e = matrix.elements;
  e[0] = axleX_m / x0;
  e[1] = (axleY_m - y0) / x0;
}

/** How far the saddle comes down the seatpost, from its height as modelled. */
export const HORST_SADDLE_DROP_M = 0.06;
const SEAT_ANGLE_RAD = (75.4 * Math.PI) / 180;

/**
 * Lowers the saddle, rails and post head of the loaded frame, once. The model cannot be rebuilt
 * from the repository (its donor files are not in it), so the vertices are moved here. The top of
 * the post shaft moves and its foot in the frame does not, so the post just shortens.
 */
export function lowerHorstSaddle(frame: THREE.Object3D): void {
  if (frame.userData.saddleLowered) {
    return;
  }
  frame.userData.saddleLowered = true;
  const dx = HORST_SADDLE_DROP_M * Math.cos(SEAT_ANGLE_RAD);
  const dy = -HORST_SADDLE_DROP_M * Math.sin(SEAT_ANGLE_RAD);
  frame.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const material = (mesh.material as THREE.Material).name;
    if (material === 'paint') {
      return;
    }
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      // Behind the bottom bracket and above the seat collar there is only the saddle and post
      if (material === 'saddle' || (x < 0 && y > 0.52)) {
        position.setXY(i, x + dx, y + dy);
      }
    }
    position.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

/** Flat pedal, in metres. `centreZ` is the middle of the platform, out from the bike's centre plane. */
export const HORST_PEDAL = {
  crankFaceZ: 0.0835,
  centreZ: 0.135,
  length: 0.1,
  width: 0.1,
  thickness: 0.016,
} as const;

/** Right-hand pedal with its spindle on the z axis. Built once and shared by both pedals. */
function createPedalParts() {
  const { crankFaceZ, centreZ, length, width, thickness } = HORST_PEDAL;
  const rail = 0.012;
  const box = (x: number, z: number, sx: number, sz: number, sy: number = thickness) =>
    new THREE.BoxGeometry(sx, sy, sz).translate(x, 0, centreZ + z);
  // Open frame: two side rails, two end rails and the spindle housing across the middle
  const body = mergeGeometries([
    box(0, -(width - rail) / 2, length, rail),
    box(0, (width - rail) / 2, length, rail),
    box(-(length - rail) / 2, 0, rail, width - 2 * rail),
    box((length - rail) / 2, 0, rail, width - 2 * rail),
    box(0, 0, 0.022, width - 2 * rail, 0.014),
  ]);
  const spindleLength = centreZ + width / 2 - 0.006 - crankFaceZ;
  const spindle = new THREE.CylinderGeometry(0.0065, 0.0065, spindleLength, 12)
    .rotateX(Math.PI / 2)
    .translate(0, 0, crankFaceZ + spindleLength / 2);
  const pin = 0.004;
  const inset = rail / 2;
  const pins = mergeGeometries(
    [-1, 1].flatMap((up) =>
      [-1, 1].flatMap((end) =>
        [-1, -1 / 3, 1 / 3, 1].map((across) =>
          new THREE.CylinderGeometry(0.0018, 0.0018, pin, 6).translate(
            end * (length / 2 - inset),
            (up * (thickness + pin)) / 2,
            centreZ + across * (width / 2 - inset),
          ),
        ),
      ),
    ),
  );
  // Linear colours of the model's `black` and `silver` materials
  const black = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.02, 0.02, 0.02),
    roughness: 0.38,
    metalness: 0.6,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.55, 0.56, 0.58),
    roughness: 0.32,
    metalness: 0.6,
  });
  return { body, spindle, pins, black, silver };
}

const PEDAL_PARTS = createPedalParts();

/**
 * The model's cranks have no pedals. These go on its crank holes, and the rider's placeholder
 * plates (in the sibling figure) are hidden while they are mounted.
 */
export function HorstPedals() {
  const ref = useRef<THREE.Group>(null);
  // Runs on every commit: the rider figure, and so its plates, can be rebuilt under us
  useLayoutEffect(() => {
    let root: THREE.Object3D | null | undefined = ref.current?.parent;
    while (root && !root.getObjectByName('rider-pedal-front')) {
      root = root.parent;
    }
    const plates = PEDALS.flatMap((p) => root?.getObjectByName(`rider-pedal-${p.name}`) ?? []);
    for (const plate of plates) {
      plate.visible = false;
    }
    return () => {
      for (const plate of plates) {
        plate.visible = true;
      }
    };
  });
  return (
    <group ref={ref} name="horst-pedals">
      {PEDALS.map((pedal) => (
        <group
          key={pedal.name}
          name={`horst-pedal-${pedal.name}`}
          position={[pedal.x, pedal.y, 0]}
          // The pedal is the same either side of its spindle, so the left one is turned round
          rotation={[0, pedal.z < 0 ? Math.PI : 0, 0]}
        >
          <mesh name="body" geometry={PEDAL_PARTS.body} material={PEDAL_PARTS.black} dispose={null} />
          <mesh name="spindle" geometry={PEDAL_PARTS.spindle} material={PEDAL_PARTS.silver} dispose={null} />
          <mesh name="pins" geometry={PEDAL_PARTS.pins} material={PEDAL_PARTS.silver} dispose={null} />
        </group>
      ))}
    </group>
  );
}

function HorstPart({ name }: { readonly name: HorstPartName }) {
  // `nodes` keeps every part, even after one has been moved out of the loaded scene into a slot.
  // Each part is on screen at most once, so the cached object is used as it is.
  const part = useGLTF(HORST_GLB, DRACO_DECODER_PATH).nodes[name];
  if (!part) {
    return null;
  }
  if (name === 'frame') {
    lowerHorstSaddle(part);
    // Here, so that the pedals appear with the loaded frame and never with its stand-in
    return (
      <>
        <primitive object={part} dispose={null} />
        <HorstPedals />
      </>
    );
  }
  return <primitive object={part} dispose={null} />;
}

export interface HorstSlotProps {
  readonly enabled: boolean;
  readonly part: HorstPartName;
  /** Size of the part across the wheel plane; 1 is as modelled. */
  readonly scale?: number;
  readonly groupRef?: Ref<THREE.Group>;
  readonly position?: readonly [number, number, number];
  readonly rotationZ?: number;
  /** The basic parts this one replaces. */
  readonly children?: ReactNode;
}

export function HorstSlot({
  enabled,
  part,
  scale = 1,
  groupRef,
  position = [0, 0, 0],
  rotationZ = 0,
  children = null,
}: HorstSlotProps) {
  if (!enabled || !canLoadBrowserGlb()) {
    return children;
  }
  return (
    <RigErrorBoundary fallback={children}>
      <Suspense fallback={children}>
        <group
          ref={groupRef}
          position={[position[0], position[1], position[2]]}
          rotation={[0, 0, rotationZ]}
          scale={[scale, scale, 1]}
          name={`horst-${part}`}
        >
          <HorstPart name={part} />
        </group>
      </Suspense>
    </RigErrorBoundary>
  );
}
