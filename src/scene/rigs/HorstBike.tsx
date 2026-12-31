/// <reference types="vite/client" />
/**
 * Experimental Horst-link bike: the basic bike's own geometry with a modelled frame and parts.
 * Each part sits in the rig group that already moves it, so the linkage is the simulated one.
 * Until the .glb has loaded, or if loading fails, every slot shows the basic part it stands in for.
 */

import { useGLTF } from '@react-three/drei';
import { type ReactNode, type Ref, Suspense } from 'react';
import type * as THREE from 'three';
import { canLoadBrowserGlb, DRACO_DECODER_PATH, RigErrorBoundary } from './CadSuspensionRigs';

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

function HorstPart({ name }: { readonly name: HorstPartName }) {
  // `nodes` keeps every part, even after one has been moved out of the loaded scene into a slot.
  // Each part is on screen at most once, so the cached object is used as it is.
  const part = useGLTF(HORST_GLB, DRACO_DECODER_PATH).nodes[name];
  if (!part) {
    return null;
  }
  if (name === 'frame') {
    lowerHorstSaddle(part);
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
