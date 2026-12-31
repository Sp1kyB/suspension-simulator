/// <reference types="vite/client" />
/**
 * Experimental Capra full-bike model. Drawn over the hidden procedural bike once its .glb has
 * loaded; until then, or if loading fails, the procedural bike stays. Posed imperatively.
 */

import { useGLTF } from '@react-three/drei';
import { forwardRef, type RefObject, Suspense, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { canLoadBrowserGlb, RigErrorBoundary } from './CadSuspensionRigs';
import { CAPRA_PARTS, createCapraPose, solveCapraPose } from './capraKinematics';
import { CAPRA_BB_HEIGHT_MM } from './capraPoses';

const MM_TO_M = 0.001;
const CAPRA_GLB = `${import.meta.env.BASE_URL}models/capra-mx-m.glb`;
const DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

/** Fetches the model. Called only once the switch is on. */
export function preloadCapraModel(): void {
  if (canLoadBrowserGlb()) {
    useGLTF.preload(CAPRA_GLB, DECODER_PATH);
  }
}

export interface CapraBikeHandle {
  applyPose(
    rearStroke_m: number,
    frontStroke_m: number,
    chassisHeave_m: number,
    chassisPitch_rad: number,
  ): void;
}

export interface CapraBikeProps {
  /** The procedural bike, hidden for as long as the Capra is on screen. */
  readonly replaces: RefObject<THREE.Object3D | null>;
}

const CapraModel = forwardRef<CapraBikeHandle, CapraBikeProps>(function CapraModel(
  { replaces },
  ref,
) {
  const gltf = useGLTF(CAPRA_GLB, DECODER_PATH);
  const { scene, parts, pose } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    return {
      scene: clone,
      parts: CAPRA_PARTS.map((name) => [name, clone.getObjectByName(name)] as const),
      pose: createCapraPose(),
    };
  }, [gltf.scene]);
  const rootRef = useRef<THREE.Group | null>(null);

  useLayoutEffect(() => {
    const replaced = replaces.current;
    if (!replaced) {
      return undefined;
    }
    replaced.visible = false;
    return () => {
      replaced.visible = true;
    };
  }, [replaces]);

  useImperativeHandle(
    ref,
    () => ({
      applyPose(rearStroke_m, frontStroke_m, chassisHeave_m, chassisPitch_rad) {
        if (rootRef.current) {
          rootRef.current.position.y = CAPRA_BB_HEIGHT_MM * MM_TO_M + chassisHeave_m;
          rootRef.current.rotation.z = chassisPitch_rad;
        }
        solveCapraPose(rearStroke_m / MM_TO_M, frontStroke_m / MM_TO_M, pose);
        for (let i = 0; i < parts.length; i += 1) {
          const part = parts[i]!;
          const node = part[1];
          if (node) {
            const motion = pose[part[0]];
            node.position.set(motion.x * MM_TO_M, motion.y * MM_TO_M, 0);
            node.rotation.z = motion.angle;
          }
        }
      },
    }),
    [parts, pose],
  );

  return (
    <group ref={rootRef} position={[0, CAPRA_BB_HEIGHT_MM * MM_TO_M, 0]} name="capra-bike">
      <primitive object={scene} />
    </group>
  );
});

export const CapraBike = forwardRef<CapraBikeHandle, CapraBikeProps>(function CapraBike(props, ref) {
  if (!canLoadBrowserGlb()) {
    return null;
  }
  return (
    <RigErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <CapraModel ref={ref} {...props} />
      </Suspense>
    </RigErrorBoundary>
  );
});
