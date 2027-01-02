/** T-34: the camera swings behind the bike through a berm and gives the user's view back exactly. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getBermSections_m } from '../src/physics/tracks/scenarios';
import { createBermCamera, getBermCameraBlend } from '../src/scene/bermCamera';

const TARGET = new THREE.Vector3(0.2, 0.6, 0);

function userCamera(x = 0.3, y = 1.1, z = 3.4) {
  const camera = new THREE.PerspectiveCamera(35, 1.4);
  camera.position.set(x, y, z);
  camera.lookAt(TARGET);
  return camera;
}

const pose = (camera: THREE.Camera) => [...camera.position.toArray(), ...camera.quaternion.toArray()];

describe('getBermCameraBlend', () => {
  it('is in place as the bike tips, and zero away from the berms', () => {
    for (const scenarioId of ['bermsGOuts', 'mixedEnduro'] as const) {
      for (const [start, end] of getBermSections_m(scenarioId)) {
        expect(getBermCameraBlend(scenarioId, start - 2.5)).toBe(0);
        expect(getBermCameraBlend(scenarioId, start)).toBeGreaterThan(0.4);
        expect(getBermCameraBlend(scenarioId, (start + end) / 2)).toBe(1);
        expect(getBermCameraBlend(scenarioId, end + 2.5)).toBe(0);
      }
    }
    expect(getBermCameraBlend('bermsGOuts', 26)).toBe(0);
    expect(getBermCameraBlend('rockGarden', 12)).toBe(0);
  });

  it('moves smoothly, with no step in the blend or its rate', () => {
    let last = 0;
    let rate = 0;
    for (let d = 0; d < 60; d += 0.01) {
      const blend = getBermCameraBlend('bermsGOuts', d);
      expect(Math.abs(blend - last)).toBeLessThan(0.006);
      expect(Math.abs(blend - last - rate)).toBeLessThan(2e-4);
      rate = blend - last;
      last = blend;
    }
  });
});

describe('createBermCamera', () => {
  /** One frame as the scene runs it: restore, controls (which leave a still view alone), apply. */
  const frame = (rig: ReturnType<typeof createBermCamera>, camera: THREE.PerspectiveCamera, blend: number) => {
    rig.restore(camera);
    rig.apply(camera, TARGET, blend);
  };

  it('ends up behind the bike, and gives back exactly the view it found', () => {
    const camera = userCamera();
    const before = pose(camera);
    const rig = createBermCamera();
    // Two berms, with scrubbing back and forth and a pause mid-berm
    for (const blend of [0, 0.2, 1, 1, 1, 0.5, 0.9, 0.1, 0, 0, 0.7, 1, 0.3, 1, 0]) {
      frame(rig, camera, blend);
      if (blend === 1) {
        expect(camera.position.x).toBeLessThan(-4);
        expect(Math.abs(camera.position.z)).toBeLessThan(2);
      }
    }
    rig.restore(camera);
    expect(pose(camera)).toEqual(before);
    expect(TARGET.toArray()).toEqual([0.2, 0.6, 0]);
  });

  it('is the same view at the same blend however it was reached', () => {
    const [a, b] = [userCamera(), userCamera()];
    const one = createBermCamera();
    const two = createBermCamera();
    frame(one, a, 0.4);
    for (const blend of [0.9, 1, 0.1, 0.4]) frame(two, b, blend);
    expect(pose(b)).toEqual(pose(a));
  });

  it('hands the view back when grabbed, until the next berm', () => {
    const camera = userCamera();
    const before = pose(camera);
    const rig = createBermCamera();
    frame(rig, camera, 1);
    rig.grab(camera);
    expect(pose(camera)).toEqual(before);
    // The drag moves the user's own view, and nothing takes it from them
    camera.position.set(-1, 1.5, 3);
    const dragged = pose(camera);
    frame(rig, camera, 1);
    rig.release();
    frame(rig, camera, 0.6);
    expect(pose(camera)).toEqual(dragged);
    frame(rig, camera, 0);
    frame(rig, camera, 1);
    expect(camera.position.x).toBeLessThan(-4);
    rig.restore(camera);
    expect(pose(camera)).toEqual(dragged);
  });

  it('does not start a swing while the pointer is down', () => {
    const camera = userCamera();
    const before = pose(camera);
    const rig = createBermCamera();
    rig.grab(camera);
    frame(rig, camera, 0.5);
    frame(rig, camera, 1);
    expect(pose(camera)).toEqual(before);
  });

  it('keeps a view placed by something else, such as refitting on resize', () => {
    const camera = userCamera();
    const rig = createBermCamera();
    frame(rig, camera, 1);
    camera.position.set(0, 1, 5);
    rig.restore(camera);
    expect(camera.position.toArray()).toEqual([0, 1, 5]);
  });
});
