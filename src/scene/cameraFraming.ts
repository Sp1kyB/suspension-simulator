/**
 * Camera framing (ISS-030 / ISS-031): the Full Bike and the isolated Fox 38 are fitted to the
 * bounds of the mounted rig and the live viewport aspect; the two short shocks use fixed presets.
 */

import { useThree } from '@react-three/fiber';
import { useEffect, type RefObject } from 'react';
import * as THREE from 'three';
import type { SuspensionPlatformId, ViewportMode, WheelSetupId } from '../types/contracts';

/** What the airtime zoom needs to know about the current Full Bike framing. */
export interface FullBikeFraming {
  /** Vertical half-extent of the view at the target [m]. */
  readonly halfView_m: number;
  /** Lift the resting framing has room for before the bike leaves the top of the view [m]. */
  readonly headroom_m: number;
}

interface OrbitLike {
  readonly target: THREE.Vector3;
  update(): unknown;
}

/** View directions (target -> camera) of the Full Bike and Fox 38 three-quarter views. */
const FULL_BIKE_VIEW = [0.04, 0.24, 2.38] as const;
const FOX38_VIEW = [0.3, 0.06, 0.92] as const;

/** Share of each half-view kept free; the vertical one clears the overlay toggles and HUD. */
const MARGIN_X = 0.05;
const MARGIN_Y = 0.14;

const SHOCK_PRESET = {
  position: [0.16, -0.09, 0.44],
  target: [0.02, -0.11, 0],
} as const;

/** World-space corners of every mesh bounding box below `root`, measured in the rig's rest pose. */
function collectRestCorners(root: THREE.Object3D): THREE.Vector3[] {
  const bike = root.name === 'bike-root' ? root : null;
  const lowers = root.getObjectByName('fox38-lowers');
  const bikePose = bike && { y: bike.position.y, pitch: bike.rotation.z };
  const lowersY = lowers?.position.y ?? 0;
  if (bike) {
    bike.position.y = bike.userData.restY_m as number;
    bike.rotation.z = 0;
  }
  if (lowers) lowers.position.y = 0;
  // The terrain follow lowers the bike's world: fit the camera as if it were level
  const world = root.parent?.parent?.name === 'terrain-world' ? root.parent.parent : null;
  const worldY = world?.position.y ?? 0;
  if (world) world.position.y = 0;
  // A berm rolls the assembly the bike sits in: fit it upright
  const assembly = bike?.parent ?? null;
  const roll = assembly && { position: assembly.position.clone(), turn: assembly.quaternion.clone() };
  assembly?.position.set(0, 0, 0);
  assembly?.quaternion.identity();
  root.updateWorldMatrix(true, true);

  const corners: THREE.Vector3[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    for (let i = 0; i < 8; i++) {
      corners.push(
        new THREE.Vector3(
          i & 1 ? max.x : min.x,
          i & 2 ? max.y : min.y,
          i & 4 ? max.z : min.z,
        ).applyMatrix4(mesh.matrixWorld),
      );
    }
  });

  if (bike && bikePose) {
    bike.position.y = bikePose.y;
    bike.rotation.z = bikePose.pitch;
  }
  if (lowers) lowers.position.y = lowersY;
  if (world) world.position.y = worldY;
  if (assembly && roll) {
    assembly.position.copy(roll.position);
    assembly.quaternion.copy(roll.turn);
  }
  root.updateWorldMatrix(true, true);
  return corners;
}

/** Closest camera along `view` that keeps every point inside the margins at this aspect. */
function fitToPoints(
  points: readonly THREE.Vector3[],
  view: readonly [number, number, number],
  fov_deg: number,
  aspect: number,
) {
  const target = new THREE.Box3().setFromPoints([...points]).getCenter(new THREE.Vector3());
  const back = new THREE.Vector3(...view).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const tanY = Math.tan(THREE.MathUtils.degToRad(fov_deg) / 2);
  const tanX = tanY * aspect;

  const rel = new THREE.Vector3();
  let distance_m = 0;
  for (const p of points) {
    rel.subVectors(p, target);
    distance_m = Math.max(
      distance_m,
      rel.dot(back) +
        Math.max(
          Math.abs(rel.dot(right)) / (tanX * (1 - MARGIN_X)),
          Math.abs(rel.dot(up)) / (tanY * (1 - MARGIN_Y)),
        ),
    );
  }
  return {
    position: target.clone().addScaledVector(back, distance_m),
    target,
    halfView_m: distance_m * tanY,
  };
}

export function CameraFramingRig({
  viewportMode,
  platformId,
  wheelSetup,
  controlsRef,
}: {
  readonly viewportMode: ViewportMode;
  readonly platformId: SuspensionPlatformId;
  readonly wheelSetup: WheelSetupId;
  readonly controlsRef: RefObject<OrbitLike | null>;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const aspect = useThree((s) => s.size.width / s.size.height);

  // Runs after the sibling rig's meshes are attached to the scene
  useEffect(() => {
    if (!(aspect > 0 && Number.isFinite(aspect))) return;

    const rigName =
      viewportMode === 'fullBike'
        ? 'bike-root'
        : platformId === 'fox38'
          ? 'fox38-procedural-rig'
          : null;
    const rig = rigName ? scene.getObjectByName(rigName) : undefined;

    let position: THREE.Vector3;
    let target: THREE.Vector3;
    delete camera.userData.fullBikeFraming;
    if (rig) {
      const points = collectRestCorners(rig);
      const fit = fitToPoints(
        points,
        viewportMode === 'fullBike' ? FULL_BIKE_VIEW : FOX38_VIEW,
        camera.fov,
        aspect,
      );
      ({ position, target } = fit);
      if (viewportMode === 'fullBike') {
        const top_m = points.reduce((max, p) => Math.max(max, p.y), 0);
        camera.userData.fullBikeFraming = {
          halfView_m: fit.halfView_m,
          headroom_m: Math.max(0, target.y + fit.halfView_m * (1 - MARGIN_Y) - top_m),
        } satisfies FullBikeFraming;
      }
    } else {
      position = new THREE.Vector3(...SHOCK_PRESET.position);
      target = new THREE.Vector3(...SHOCK_PRESET.target);
    }

    camera.position.copy(position);
    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.update();
    } else {
      camera.lookAt(target);
    }
  }, [camera, scene, controlsRef, viewportMode, platformId, wheelSetup, aspect]);

  return null;
}
