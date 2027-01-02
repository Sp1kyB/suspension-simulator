/**
 * Zero-Commit Imperative R3F useFrame Sync Hook (M4-02)
 * Advances the non-React PlaybackController clock and writes directly to
 * procedural Three.js rig handles without triggering React / Zustand updates.
 */

import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import type * as THREE from 'three';
import { playbackController } from '../../telemetry/playbackController';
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

export function useImperativeRigSync({
  fullBikeRef,
  isolatedRigRef,
  terrainRef,
  worldRef,
  driveClock = true,
}: UseImperativeRigSyncOptions): void {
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
