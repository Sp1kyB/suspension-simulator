/**
 * Zero-Commit Imperative R3F useFrame Sync Hook (M4-02)
 * Advances the non-React PlaybackController clock and writes directly to
 * procedural Three.js rig handles without triggering React / Zustand updates.
 */

import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { playbackController } from '../../telemetry/playbackController';
import { createBermCamera } from '../bermCamera';
import type { FullBikeFraming } from '../cameraFraming';
import type { FullBikeRigHandle } from '../rigs/FullBikeEnduroRig';
import type { ProceduralRigHandle } from '../rigs/rigTypes';
import type { TerrainFloorHandle } from '../TerrainFloor';

/** Used until the camera has been fitted to the mounted rig (see cameraFraming). */
const DEFAULT_FRAMING: FullBikeFraming = { halfView_m: 0.754, headroom_m: 0.1 };
const FULL_BIKE_PERSPECTIVE_GAIN = 1.45; // Extra zoom-out: the camera looks slightly down on a high bike

/** Camera zoom that keeps both the airborne Full Bike and the ground datum in frame. */
export function getFullBikeZoom(
  chassisHeave_m: number,
  { halfView_m, headroom_m }: FullBikeFraming = DEFAULT_FRAMING,
): number {
  const excess_m = Math.max(0, chassisHeave_m - headroom_m);
  return halfView_m / (halfView_m + excess_m * FULL_BIKE_PERSPECTIVE_GAIN);
}

export interface UseImperativeRigSyncOptions {
  readonly fullBikeRef: RefObject<FullBikeRigHandle | null>;
  readonly isolatedRigRef: RefObject<ProceduralRigHandle | null>;
  readonly terrainRef?: RefObject<TerrainFloorHandle | null>;
  /** Parent of the bike and the floor, lowered so the camera follows the terrain. */
  readonly worldRef?: RefObject<THREE.Group | null>;
  readonly driveClock?: boolean;
}

/** What of the orbit controls the berm camera needs. */
interface OrbitLike {
  readonly target: THREE.Vector3;
  addEventListener(type: 'start' | 'end', listener: () => void): void;
  removeEventListener(type: 'start' | 'end', listener: () => void): void;
}

export function useImperativeRigSync({
  fullBikeRef,
  isolatedRigRef,
  terrainRef,
  worldRef,
  driveClock = true,
}: UseImperativeRigSyncOptions): void {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null;
  const bermCamera = useMemo(createBermCamera, []);

  useEffect(() => {
    if (!controls) return;
    const grab = () => bermCamera.grab(camera);
    const release = () => bermCamera.release();
    controls.addEventListener('start', grab);
    controls.addEventListener('end', release);
    return () => {
      controls.removeEventListener('start', grab);
      controls.removeEventListener('end', release);
      bermCamera.restore(camera);
    };
  }, [bermCamera, camera, controls]);

  // Before the orbit controls update (priority -1), so they only ever see the user's own view
  useFrame((state) => bermCamera.restore(state.camera), -2);

  useFrame((state, delta) => {
    if (driveClock) {
      playbackController.tick(delta);
    }

    const frame = playbackController.getFrameView();
    const fullBike = fullBikeRef.current;
    if (fullBike) {
      fullBike.applyPose(frame);
    }

    let terrainHeight_m = 0;
    const terrain = terrainRef?.current;
    if (fullBike && terrain) {
      const context = playbackController.getActiveTrailContext();
      terrainHeight_m = terrain.update(context, frame.playheadTime_s);
      fullBike.setGroundVisible(context === null);
      const root = fullBike.getRoot();
      if (root) {
        terrain.leanOnBank(root, frame.playheadTime_s);
      }
      if (worldRef?.current) {
        worldRef.current.position.y = -terrainHeight_m;
      }
    }

    // Zoom out for airtime, not for riding high up on the course
    const zoom = fullBike
      ? getFullBikeZoom(
          frame.bikePose.chassisHeave_m - terrainHeight_m,
          state.camera.userData.fullBikeFraming,
        )
      : 1;
    if (state.camera.zoom !== zoom) {
      state.camera.zoom = zoom;
      state.camera.updateProjectionMatrix();
    }

    if (controls) {
      bermCamera.apply(
        state.camera as THREE.PerspectiveCamera,
        controls.target,
        fullBike && terrain ? terrain.bermCameraBlend(frame.playheadTime_s) : 0,
      );
    }

    const isolated = isolatedRigRef.current;
    if (isolated) {
      isolated.applyState(
        frame.current.stroke_m,
        frame.current.shaftVel_mps,
        frame.current.bottomOutActive,
        frame.travelMarks.current_m,
      );
    }
  });
}
