/**
 * Modular Hybrid CAD Bike Chassis & Wheel Parts (M7-02)
 * Loads Draco-compressed bike sub-assemblies from /models/*.glb via drei's useGLTF
 * (using local /draco/ decoders) with RigErrorBoundary + Suspense falling back cleanly
 * to the existing procedural geometry inside FullBikeEnduroRig.tsx.
 *
 * All origin/axis contracts match src/physics/constants/frameGeometry.ts (29er baseline):
 *  - bike-4bar-front-triangle.glb: BB = (0,0,0), head tube aligned to htLower -> htUpper
 *  - bike-4bar-chainstay.glb:      pMain = (0,0,0), pHorst = (+lCs_m, 0, 0)
 *  - bike-4bar-seatstay.glb:       pHorst = (0,0,0), pRss = (+lSs_m, 0, 0)
 *  - bike-4bar-rocker.glb:         pRockerFrame = (0,0,0)
 *  - bike-wheel.glb:               hub = (0,0,0), axle = Z, outer radius = 0.372 m exact
 */

import { useGLTF } from '@react-three/drei';
import { type ReactNode, Suspense, useEffect, useMemo } from 'react';
import {
  canLoadBrowserGlb,
  cloneSceneWithUniqueMaterials,
  disposeClonedMaterials,
  DRACO_DECODER_PATH,
  RigErrorBoundary,
} from './CadSuspensionRigs';

const FRONT_TRIANGLE_GLB = '/models/bike-4bar-front-triangle.glb';
const CHAINSTAY_GLB = '/models/bike-4bar-chainstay.glb';
const SEATSTAY_GLB = '/models/bike-4bar-seatstay.glb';
const ROCKER_GLB = '/models/bike-4bar-rocker.glb';
const WHEEL_GLB = '/models/bike-wheel.glb';

/** Exact normalized outer radius baked into bike-wheel.glb [m]. */
export const CAD_WHEEL_BASE_RADIUS_M = 0.372;

// Preload bike GLBs only in browser environments (never in Node/Vitest)
if (canLoadBrowserGlb()) {
  useGLTF.preload(FRONT_TRIANGLE_GLB, DRACO_DECODER_PATH);
  useGLTF.preload(CHAINSTAY_GLB, DRACO_DECODER_PATH);
  useGLTF.preload(SEATSTAY_GLB, DRACO_DECODER_PATH);
  useGLTF.preload(ROCKER_GLB, DRACO_DECODER_PATH);
  useGLTF.preload(WHEEL_GLB, DRACO_DECODER_PATH);
}

interface CadPartMeshProps {
  readonly url: string;
  readonly scale?: readonly [number, number, number];
}

function CadPartMesh({ url, scale }: CadPartMeshProps) {
  const gltf = useGLTF(url, DRACO_DECODER_PATH);
  const clonedScene = useMemo(() => cloneSceneWithUniqueMaterials(gltf.scene), [gltf.scene]);

  useEffect(() => {
    return () => {
      disposeClonedMaterials(clonedScene);
    };
  }, [clonedScene]);

  return (
    <primitive
      object={clonedScene}
      scale={scale ? [scale[0], scale[1], scale[2]] : undefined}
    />
  );
}

export interface CadHybridPartProps {
  readonly fallback: ReactNode;
}

function wrapCadPart(url: string, fallback: ReactNode, scale?: readonly [number, number, number]): ReactNode {
  if (!canLoadBrowserGlb()) {
    return fallback;
  }
  return (
    <RigErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <CadPartMesh url={url} scale={scale} />
      </Suspense>
    </RigErrorBoundary>
  );
}

export function CadFrontTriangle({ fallback }: CadHybridPartProps) {
  return wrapCadPart(FRONT_TRIANGLE_GLB, fallback);
}

export function CadChainstay({ fallback }: CadHybridPartProps) {
  return wrapCadPart(CHAINSTAY_GLB, fallback);
}

export function CadSeatstay({ fallback }: CadHybridPartProps) {
  return wrapCadPart(SEATSTAY_GLB, fallback);
}

export function CadRocker({ fallback }: CadHybridPartProps) {
  return wrapCadPart(ROCKER_GLB, fallback);
}

export interface CadWheelProps extends CadHybridPartProps {
  /** Target outer tyre radius in metres (0.372 for 29er, 0.353 for 27.5" mullet rear). */
  readonly outerRadius_m: number;
  readonly name: string;
}

export function CadWheel({ outerRadius_m, name, fallback }: CadWheelProps) {
  // Uniform XY scale guarantees exact tyre contact on Y = 0; keep Z lateral width close to nominal
  const xyScale = outerRadius_m / CAD_WHEEL_BASE_RADIUS_M;
  return (
    <group name={name}>
      {wrapCadPart(WHEEL_GLB, fallback, [xyScale, xyScale, 1])}
    </group>
  );
}
