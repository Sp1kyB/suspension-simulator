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
  useFrame((_state, delta) => {
    if (driveClock) {
      playbackController.tick(delta);
    }

    const frame = playbackController.getFrameView();
    const fullBike = fullBikeRef.current;
    if (fullBike) {
      fullBike.applyPose(frame);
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
