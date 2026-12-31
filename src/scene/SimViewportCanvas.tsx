/**
 * R3F Viewport Shell & Studio Lighting Rig (M4-02)
 * Subscribes ONLY to low-frequency Zustand configuration values.
 * All 60 fps suspension articulation happens imperatively via useImperativeRigSync.
 */

import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { type ComponentRef, useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { selectCadModels, selectStudioLook, useSimConfigStore } from '../store/useSimConfigStore';
import { passivePlatformFor, playbackController } from '../telemetry/playbackController';
import { CameraFramingRig } from './cameraFraming';
import { useImperativeRigSync } from './hooks/useImperativeRigSync';
import { TerrainFloor, type TerrainFloorHandle } from './TerrainFloor';
import {
  FloatX2HybridRig,
  Fox38HybridRig,
  preloadCadModels,
  SuperDeluxeCoilHybridRig,
} from './rigs/CadSuspensionRigs';
import { preloadCapraModel } from './rigs/CapraBike';
import { FullBikeEnduroRig, type FullBikeRigHandle } from './rigs/FullBikeEnduroRig';
import { preloadHorstModel } from './rigs/HorstBike';
import type { ProceduralRigHandle } from './rigs/rigTypes';
import { ViewportErrorBoundary } from './ViewportErrorBoundary';

/** Lightweight procedural studio IBL — skipped under headless mock WebGL contexts in Vitest. */
function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const hasWebGL =
    Boolean(gl?.capabilities) && typeof gl.getContext === 'function' && Boolean(gl.getContext());
  if (!hasWebGL) {
    return null;
  }
  return (
    <Environment resolution={64} frames={1}>
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#f8fbff"
        position={[0, 5, 2]}
        rotation={[Math.PI * 0.42, 0, 0]}
        scale={[8, 4, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.4}
        color="#b8d4f5"
        position={[-5, 2, -2]}
        rotation={[0, Math.PI * 0.4, 0]}
        scale={[6, 3, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.2}
        color="#ffe6cc"
        position={[5, 1.5, 3]}
        rotation={[0, -Math.PI * 0.35, 0]}
        scale={[5, 3, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.6}
        color="#263140"
        position={[0, -4, 0]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        scale={[10, 10, 1]}
      />
    </Environment>
  );
}

export interface SimViewportCanvasProps {
  readonly driveClock?: boolean;
  readonly cutaway?: boolean;
}

export function SceneContent({
  driveClock = true,
  cutaway = false,
}: SimViewportCanvasProps) {
  const viewportMode = useSimConfigStore((s) => s.viewportMode);
  const cadModels = useSimConfigStore(selectCadModels);
  const studio = useSimConfigStore(selectStudioLook);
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

  const perPlatformTuning = useSimConfigStore((s) => s.perPlatformTuning);
  const fittedShockId = useSimConfigStore((s) => s.fittedShockId);
  const passiveTuning = perPlatformTuning[passivePlatformFor(platformId, fittedShockId)];

  // On the dyno the passive end's ride height follows its stored setup (ISS-047)
  useEffect(() => {
    playbackController.setPlatformSetups(perPlatformTuning, fittedShockId);
  }, [perPlatformTuning, fittedShockId]);

  useEffect(() => {
    if (cadModels) {
      preloadCadModels();
    }
  }, [cadModels]);

  const capraModel = useSimConfigStore((s) => s.capraModel);
  useEffect(() => {
    if (capraModel) {
      preloadCapraModel();
    }
  }, [capraModel]);

  const realisticGround = useSimConfigStore((s) => s.realisticGround);
  const horstModel = useSimConfigStore((s) => s.horstModel);
  useEffect(() => {
    if (horstModel) {
      preloadHorstModel();
    }
  }, [horstModel]);

  const fullBikeRef = useRef<FullBikeRigHandle | null>(null);
  const isolatedRigRef = useRef<ProceduralRigHandle | null>(null);
  const terrainRef = useRef<TerrainFloorHandle | null>(null);
  const worldRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);

  useImperativeRigSync({ fullBikeRef, isolatedRigRef, terrainRef, worldRef, driveClock });

  const fox38Variant: 'grip2' | 'gripX2' = damperVariantId === 'gripX2' ? 'gripX2' : 'grip2';

  return (
    <>
      <color attach="background" args={['#0c1219']} />
      {/* The studio environment adds light of its own, so the direct lights are dimmed with it */}
      <ambientLight intensity={studio ? 0.35 : 0.42} />
      <hemisphereLight
        color="#a9c8e8"
        groundColor="#1d242e"
        intensity={studio ? 0.55 : 0.65}
      />
      <directionalLight
        position={[2.8, 4.2, 3.4]}
        intensity={studio ? 1.5 : 1.65}
        color="#f5f8fc"
      />
      <directionalLight position={[-2.6, 1.8, -2.4]} intensity={0.85} color="#8ab4f8" />
      <directionalLight position={[0.4, -1.2, 2.2]} intensity={0.35} color="#ffd6a5" />
      {/* Rim light from behind to separate the frame from the background */}
      <directionalLight position={[-1.2, 2.6, -3.0]} intensity={1.1} color="#cfe0ff" />

      {studio ? <StudioEnvironment /> : null}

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
        // The whole bike is framed whichever end is selected, so selecting must not move the camera
        platformId={viewportMode === 'fullBike' ? 'fox38' : platformId}
        wheelSetup={wheelSetup}
        controlsRef={controlsRef}
      />

      {viewportMode === 'fullBike' ? (
        <group ref={worldRef} name="terrain-world">
          <TerrainFloor ref={terrainRef} realistic={realisticGround} />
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
            passiveTuning={passiveTuning}
            cutaway={cutaway}
          />
        </group>
      ) : platformId === 'fox38' ? (
        <Fox38HybridRig
          ref={isolatedRigRef}
          damperVariantId={fox38Variant}
          volumeTokens={volumeTokens}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          lsrClicksOut={lsrClicksOut}
          hsrClicksOut={hsrClicksOut}
          cutaway={cutaway}
        />
      ) : platformId === 'floatX2' ? (
        <FloatX2HybridRig
          ref={isolatedRigRef}
          volumeTokens={volumeTokens}
          lscClicksOut={lscClicksOut}
          hscClicksOut={hscClicksOut}
          lsrClicksOut={lsrClicksOut}
          hsrClicksOut={hsrClicksOut}
          cutaway={cutaway}
        />
      ) : (
        <SuperDeluxeCoilHybridRig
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
          // Whole CSS pixels: three.js rounds a fractional size one way on resize and another after an
          // off-screen pass (the studio environment), which shifts the picture and the grid lines
          resize={{ offsetSize: true }}
          camera={{ fov: 35, near: 0.05, far: 40, position: [0.22, 0.72, 2.38] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <SceneContent driveClock={driveClock} cutaway={cutaway} />
        </Canvas>
      </ViewportErrorBoundary>
    </div>
  );
}
