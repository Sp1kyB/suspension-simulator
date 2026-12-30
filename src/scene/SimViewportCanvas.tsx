/**
 * R3F Viewport Shell & Studio Lighting Rig (M4-02)
 * Subscribes ONLY to low-frequency Zustand configuration values.
 * All 60 fps suspension articulation happens imperatively via useImperativeRigSync.
 */

import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { type ComponentRef, useEffect, useRef } from 'react';
import { useSimConfigStore } from '../store/useSimConfigStore';
import type { SuspensionPlatformId, ViewportMode } from '../types/contracts';
import { useImperativeRigSync } from './hooks/useImperativeRigSync';
import { FloatX2ProceduralRig } from './rigs/FloatX2ProceduralRig';
import { Fox38ProceduralRig } from './rigs/Fox38ProceduralRig';
import { FullBikeEnduroRig, type FullBikeRigHandle } from './rigs/FullBikeEnduroRig';
import type { ProceduralRigHandle } from './rigs/rigTypes';
import { SuperDeluxeCoilRig } from './rigs/SuperDeluxeCoilRig';
import { ViewportErrorBoundary } from './ViewportErrorBoundary';

export interface SimViewportCanvasProps {
  readonly driveClock?: boolean;
  readonly cutaway?: boolean;
}

interface CameraPreset {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

function getCameraPreset(
  viewportMode: ViewportMode,
  platformId: SuspensionPlatformId,
): CameraPreset {
  if (viewportMode === 'fullBike') {
    return {
      position: [0.22, 0.72, 2.38],
      target: [0.18, 0.48, 0],
    };
  }
  if (platformId === 'fox38') {
    return {
      position: [0.32, -0.18, 0.92],
      target: [0.02, -0.24, 0],
    };
  }
  return {
    position: [0.16, -0.09, 0.44],
    target: [0.02, -0.11, 0],
  };
}

function CameraFramingRig({
  viewportMode,
  platformId,
  controlsRef,
}: {
  readonly viewportMode: ViewportMode;
  readonly platformId: SuspensionPlatformId;
  readonly controlsRef: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  const { camera } = useThree();

  useEffect(() => {
    const preset = getCameraPreset(viewportMode, platformId);
    camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    if (controlsRef.current) {
      controlsRef.current.target.set(preset.target[0], preset.target[1], preset.target[2]);
      controlsRef.current.update();
    } else {
      camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
    }
  }, [camera, controlsRef, viewportMode, platformId]);

  return null;
}

function SceneContent({
  driveClock = true,
  cutaway = false,
}: SimViewportCanvasProps) {
  const viewportMode = useSimConfigStore((s) => s.viewportMode);
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const damperVariantId = useSimConfigStore((s) => s.tuning.damperVariantId);
  const wheelSetup = useSimConfigStore((s) => s.tuning.wheelSetup);
  const volumeTokens = useSimConfigStore((s) => s.tuning.volumeTokens);
  const coilRate_lbIn = useSimConfigStore((s) => s.tuning.coilRate_lbIn);
  const coilPreloadTurns = useSimConfigStore((s) => s.tuning.coilPreloadTurns);
  const hboPosition = useSimConfigStore((s) => s.tuning.hboPosition);
  const lscClicksOut = useSimConfigStore((s) => s.tuning.lscClicksOut);
  const hscClicksOut = useSimConfigStore((s) => s.tuning.hscClicksOut);
  const lsrClicksOut = useSimConfigStore((s) => s.tuning.lsrClicksOut);
  const hsrClicksOut = useSimConfigStore((s) => s.tuning.hsrClicksOut);

  const fullBikeRef = useRef<FullBikeRigHandle | null>(null);
  const isolatedRigRef = useRef<ProceduralRigHandle | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  useImperativeRigSync({ fullBikeRef, isolatedRigRef, driveClock });

  const fox38Variant: 'grip2' | 'gripX2' = damperVariantId === 'gripX2' ? 'gripX2' : 'grip2';

  return (
    <>
      <color attach="background" args={['#0c1219']} />
      <ambientLight intensity={0.42} />
      <hemisphereLight args={['#a9c8e8', '#1d242e', 0.65]} />
      <directionalLight position={[2.8, 4.2, 3.4]} intensity={1.65} color="#f5f8fc" />
      <directionalLight position={[-2.6, 1.8, -2.4]} intensity={0.85} color="#8ab4f8" />
      <directionalLight position={[0.4, -1.2, 2.2]} intensity={0.35} color="#ffd6a5" />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.22}
        maxDistance={6.0}
      />

      <CameraFramingRig
        viewportMode={viewportMode}
        platformId={platformId}
        controlsRef={controlsRef}
      />

      {viewportMode === 'fullBike' ? (
        <FullBikeEnduroRig
          ref={fullBikeRef}
          wheelSetup={wheelSetup}
          platformId={platformId}
          damperVariantId={damperVariantId}
          volumeTokens={volumeTokens}
          coilRate_lbIn={coilRate_lbIn}
          coilPreloadTurns={coilPreloadTurns}
          hboPosition={hboPosition}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          lsrClicksOut={lsrClicksOut}
          hsrClicksOut={hsrClicksOut}
          cutaway={cutaway}
        />
      ) : platformId === 'fox38' ? (
        <Fox38ProceduralRig
          ref={isolatedRigRef}
          damperVariantId={fox38Variant}
          volumeTokens={volumeTokens}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          cutaway={cutaway}
        />
      ) : platformId === 'floatX2' ? (
        <FloatX2ProceduralRig
          ref={isolatedRigRef}
          volumeTokens={volumeTokens}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          lsrClicksOut={lsrClicksOut}
          hsrClicksOut={hsrClicksOut}
          cutaway={cutaway}
        />
      ) : (
        <SuperDeluxeCoilRig
          ref={isolatedRigRef}
          coilRate_lbIn={coilRate_lbIn}
          coilPreloadTurns={coilPreloadTurns}
          hboPosition={hboPosition}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          lsrClicksOut={lsrClicksOut}
        />
      )}
    </>
  );
}

export function SimViewportCanvas({
  driveClock = true,
  cutaway = false,
}: SimViewportCanvasProps) {
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <ViewportErrorBoundary driveClock={driveClock}>
        <Canvas
          dpr={[1, 2]}
          camera={{ fov: 35, near: 0.05, far: 40, position: [0.22, 0.72, 2.38] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <SceneContent driveClock={driveClock} cutaway={cutaway} />
        </Canvas>
      </ViewportErrorBoundary>
    </div>
  );
}
