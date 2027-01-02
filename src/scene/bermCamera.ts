/**
 * Through a berm the camera swings in behind the bike, where the bank and the lean read, then goes
 * back to where the user had it. The user's view is never changed: it is saved before the camera is
 * moved for a frame and put back before the controls next see it, so nothing can build up.
 * Display only; no React, and no allocations per frame.
 */

import * as THREE from 'three';
import { getBermSections_m } from '../physics/tracks/scenarios';
import type { TrailScenarioId } from '../types/contracts';

// All [CALIBRATED ESTIMATE], appearance only
/** The swing starts this far before the berm and is complete this far into it [m]. */
const EASE_IN_FROM_M = -2.5;
const EASE_IN_TO_M = 2;
/** The swing back starts this far before the end of the berm and is complete this far past it [m]. */
const EASE_OUT_FROM_M = -2;
const EASE_OUT_TO_M = 2.5;
/** The view behind: what it looks at, and from where. A little off dead rear, towards the inside. */
const BEHIND_TARGET = new THREE.Vector3(0.5, 0.45, 0.4);
const BEHIND_DISTANCE_M = 5.1;
const BEHIND_AZIMUTH_RAD = THREE.MathUtils.degToRad(-78);
const BEHIND_POLAR_RAD = THREE.MathUtils.degToRad(83);
/** Narrower viewports than this stand further back, so the leaning rider stays in view. */
const MIN_ASPECT = 0.8;

/** Zero velocity and acceleration at both ends. */
function ease(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (6 * t - 15) + 10);
}

/** How far the camera is swung behind the bike with its middle at distance d_m: 0 to 1. */
export function getBermCameraBlend(scenarioId: TrailScenarioId, d_m: number): number {
  const sections = getBermSections_m(scenarioId);
  let blend = 0;
  for (let i = 0; i < sections.length; i++) {
    const into_m = d_m - sections[i]![0];
    const past_m = d_m - sections[i]![1];
    const here = Math.min(
      ease((into_m - EASE_IN_FROM_M) / (EASE_IN_TO_M - EASE_IN_FROM_M)),
      ease((EASE_OUT_TO_M - past_m) / (EASE_OUT_TO_M - EASE_OUT_FROM_M)),
    );
    blend = Math.max(blend, here);
  }
  return blend;
}

export interface BermCamera {
  /** Put the user's view back. Run before the controls update. */
  restore(camera: THREE.Camera): void;
  /** Swing the user's view `blend` of the way behind the bike. Run after the controls update. */
  apply(camera: THREE.PerspectiveCamera, target: THREE.Vector3, blend: number): void;
  /** The user has taken hold: hand the view back and leave it alone for the rest of this berm. */
  grab(camera: THREE.Camera): void;
  release(): void;
}

export function createBermCamera(): BermCamera {
  const userPosition = new THREE.Vector3();
  const userTurn = new THREE.Quaternion();
  /** Where this put the camera: if it is elsewhere, something else has since placed it. */
  const placed = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const orbit = new THREE.Spherical();
  let moved = false;
  let held = false;
  /** The user touched the camera during this berm. */
  let declined = false;

  const restore = (camera: THREE.Camera) => {
    if (!moved) return;
    moved = false;
    if (camera.position.equals(placed)) {
      camera.position.copy(userPosition);
      camera.quaternion.copy(userTurn);
    }
  };

  return {
    restore,
    apply(camera, target, blend) {
      if (blend <= 0) {
        declined = false;
        return;
      }
      if (held) declined = true;
      if (declined) return;

      userPosition.copy(camera.position);
      userTurn.copy(camera.quaternion);
      // Swing round the point looked at, rather than cutting straight through the bike
      orbit.setFromVector3(offset.subVectors(camera.position, target));
      const behind_m = BEHIND_DISTANCE_M * Math.max(1, MIN_ASPECT / camera.aspect);
      const turn = BEHIND_AZIMUTH_RAD - orbit.theta;
      // The short way round
      orbit.theta += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
      orbit.phi += (BEHIND_POLAR_RAD - orbit.phi) * blend;
      orbit.radius += (behind_m - orbit.radius) * blend;
      aim.lerpVectors(target, BEHIND_TARGET, blend);
      camera.position.setFromSpherical(orbit).add(aim);
      camera.lookAt(aim);
      placed.copy(camera.position);
      moved = true;
    },
    grab(camera) {
      held = true;
      if (moved) {
        declined = true;
        restore(camera);
      }
    },
    release() {
      held = false;
    },
  };
}
