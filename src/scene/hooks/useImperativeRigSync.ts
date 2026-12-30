/**
 * Zero-Commit Imperative R3F useFrame Sync Hook (M4-02)
 * Advances the non-React PlaybackController clock and writes directly to
 * procedural Three.js rig handles without triggering React / Zustand updates.
 */

import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { playbackController } from '../../telemetry/playbackController';
import type { FullBikeRigHandle } from '../rigs/FullBikeEnduroRig';
import type { ProceduralRigHandle } from '../rigs/rigTypes';

const FULL_BIKE_HALF_VIEW_M = 0.754; // Vertical half-extent of the Full Bike camera preset
const FULL_BIKE_HEADROOM_M = 0.1; // Lift the preset framing already has room for
const FULL_BIKE_PERSPECTIVE_GAIN = 1.45; // Extra zoom-out: the camera looks slightly down on a high bike

/** Camera zoom that keeps both the airborne Full Bike and the ground datum in frame. */
export function getFullBikeZoom(chassisHeave_m: number): number {
  const excess_m = Math.max(0, chassisHeave_m - FULL_BIKE_HEADROOM_M);
  return FULL_BIKE_HALF_VIEW_M / (FULL_BIKE_HALF_VIEW_M + excess_m * FULL_BIKE_PERSPECTIVE_GAIN);
}

export interface UseImperativeRigSyncOptions {
  readonly fullBikeRef: RefObject<FullBikeRigHandle | null>;
  readonly isolatedRigRef: RefObject<ProceduralRigHandle | null>;
  readonly driveClock?: boolean;
}

export function useImperativeRigSync({
  fullBikeRef,
  isolatedRigRef,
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

    const zoom = fullBike ? getFullBikeZoom(frame.bikePose.chassisHeave_m) : 1;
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
      );
    }
  });
}
