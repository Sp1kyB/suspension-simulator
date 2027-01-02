/// <reference types="vite/client" />
/**
 * Experimental Capra full-bike model. Drawn over the hidden procedural bike once its .glb has
 * loaded; until then, or if loading fails, the procedural bike stays. Posed imperatively.
 * The fork and shock are the app's CAD models; the model's own plain ones show only until those
 * have loaded, or if they fail.
 */

import { useGLTF } from '@react-three/drei';
import {
  forwardRef,
  type RefObject,
  Suspense,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type * as THREE from 'three';
import type { SuspensionTuningParams, WheelSetupId } from '../../types/contracts';
import type { PlaybackFrameView } from '../../telemetry/playbackController';
import {
  canLoadBrowserGlb,
  FloatX2HybridRig,
  Fox38HybridRig,
  RigErrorBoundary,
  SuperDeluxeCoilHybridRig,
} from './CadSuspensionRigs';
import {
  CAPRA_FORK_MOUNT,
  CAPRA_MAX_STROKE_MM,
  CAPRA_PARTS,
  CAPRA_SHOCK_MOUNT,
  createCapraPose,
  getCapraStance,
  setCapraHoseMatrix,
  solveCapraPose,
} from './capraKinematics';
import { CAPRA_PIVOTS } from './capraPoses';
import { clampNumber, type ProceduralRigHandle } from './rigTypes';

const MM_TO_M = 0.001;
const CAPRA_GLB = `${import.meta.env.BASE_URL}models/capra-mx-m.glb`;
const DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;
/** The model's own plain parts, each hidden once the CAD part that replaces it is on screen. */
const SIMPLE_FORK = ['simpleForkUpper', 'simpleForkLower'] as const;
const SIMPLE_SHOCK = ['simpleShockBody', 'simpleShockShaft'] as const;

/** Fetches the model. Called only once the switch is on. */
export function preloadCapraModel(): void {
  if (canLoadBrowserGlb()) {
    useGLTF.preload(CAPRA_GLB, DECODER_PATH);
  }
}

export interface CapraBikeHandle {
  applyPose(
    bikePose: PlaybackFrameView['bikePose'],
    travelMarks?: PlaybackFrameView['travelMarks'],
    wheelAngles?: PlaybackFrameView['wheelAngles'],
  ): void;
}

/** The stored settings a CAD fork or shock shows on its dials, spring and spacers. */
export type CapraSuspensionSetup = Pick<
  SuspensionTuningParams,
  | 'platformId'
  | 'damperVariantId'
  | 'volumeTokens'
  | 'coilRate_lbIn'
  | 'coilPreloadTurns'
  | 'lscClicksOut'
  | 'hscClicksOut'
  | 'lsrClicksOut'
  | 'hsrClicksOut'
> & { readonly hboPosition: number };

export interface CapraBikeProps {
  /** The procedural bike, hidden for as long as the Capra is on screen. */
  readonly replaces: RefObject<THREE.Object3D | null>;
  readonly wheelSetup: WheelSetupId;
  readonly forkSetup: CapraSuspensionSetup;
  readonly shockSetup: CapraSuspensionSetup;
  readonly forkCutaway: boolean;
  readonly shockCutaway: boolean;
}

/** Shows or hides the named parts of the model. */
function setVisible(scene: THREE.Object3D, names: readonly string[], visible: boolean): void {
  for (const name of names) {
    const node = scene.getObjectByName(name);
    if (node) {
      node.visible = visible;
    }
  }
}

const CapraModel = forwardRef<CapraBikeHandle, CapraBikeProps>(function CapraModel(
  { replaces, wheelSetup, forkSetup, shockSetup, forkCutaway, shockCutaway },
  ref,
) {
  const gltf = useGLTF(CAPRA_GLB, DECODER_PATH);
  const { scene, parts, pose, hose } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const frontHose = clone.getObjectByName('frontHose');
    if (frontHose) {
      frontHose.matrixAutoUpdate = false;
    }
    return {
      scene: clone,
      parts: CAPRA_PARTS.map((name) => [name, clone.getObjectByName(name)] as const),
      pose: createCapraPose(),
      hose: frontHose,
    };
  }, [gltf.scene]);
  const rootRef = useRef<THREE.Group | null>(null);
  const shockMountRef = useRef<THREE.Group | null>(null);
  const forkRef = useRef<ProceduralRigHandle | null>(null);
  const shockRef = useRef<ProceduralRigHandle | null>(null);

  const onForkMount = useCallback(
    (mounted: boolean) => setVisible(scene, SIMPLE_FORK, !mounted),
    [scene],
  );
  const onShockMount = useCallback(
    (mounted: boolean) => setVisible(scene, SIMPLE_SHOCK, !mounted),
    [scene],
  );

  useLayoutEffect(() => {
    const replaced = replaces.current;
    if (!replaced) {
      return undefined;
    }
    replaced.visible = false;
    return () => {
      replaced.visible = true;
    };
  }, [replaces]);

  const stance = useMemo(() => getCapraStance(wheelSetup), [wheelSetup]);
  useLayoutEffect(() => {
    // Scaled about each axle across the wheel plane only, so the tyres keep their width
    const rearRim = scene.getObjectByName('rearRim');
    if (rearRim) {
      const [x, y] = CAPRA_PIVOTS.axle0;
      const s = stance.rearRimScale;
      rearRim.scale.set(s, s, 1);
      rearRim.position.set((1 - s) * x * MM_TO_M, (1 - s) * y * MM_TO_M, 0);
    }
    const frontWheel = scene.getObjectByName('frontWheel');
    if (frontWheel) {
      const [x, y] = CAPRA_PIVOTS.frontAxle0;
      const s = stance.frontRimScale;
      for (const child of frontWheel.children) {
        if (child.name === 'hub') {
          continue;
        }
        if (child.userData.baseX === undefined) {
          child.userData.baseX = child.position.x;
          child.userData.baseY = child.position.y;
        }
        child.scale.set(s, s, 1);
        child.position.set(
          (child.userData.baseX as number) * s + (1 - s) * x * MM_TO_M,
          (child.userData.baseY as number) * s + (1 - s) * y * MM_TO_M,
          child.position.z,
        );
      }
    }
  }, [scene, stance]);

  useImperativeHandle(
    ref,
    () => ({
      applyPose(bikePose, travelMarks, wheelAngles) {
        if (rootRef.current) {
          rootRef.current.position.y = stance.bbHeight_mm * MM_TO_M + bikePose.chassisHeave_m;
          rootRef.current.rotation.z = stance.pitch_rad + bikePose.chassisPitch_rad;
        }
        if (hose) {
          setCapraHoseMatrix(hose.matrix.elements, bikePose.frontStroke_m);
          hose.matrixWorldNeedsUpdate = true;
        }
        const rearStroke_mm = bikePose.rearStroke_m / MM_TO_M;
        solveCapraPose(rearStroke_mm, bikePose.frontStroke_m / MM_TO_M, pose);
        if (shockMountRef.current) {
          shockMountRef.current.rotation.z = CAPRA_SHOCK_MOUNT.angle + pose.shockBody.angle;
        }
        forkRef.current?.applyState(
          bikePose.frontStroke_m,
          bikePose.frontShaftVel_mps,
          bikePose.frontBottomOut,
          travelMarks?.front_m,
        );
        // Held to the pose table's range, so the CAD lower eye never leaves the clevis
        shockRef.current?.applyState(
          clampNumber(rearStroke_mm, 0, CAPRA_MAX_STROKE_MM) * MM_TO_M,
          bikePose.rearShaftVel_mps,
          bikePose.rearBottomOut,
          travelMarks &&
            clampNumber(travelMarks.rear_m, 0, CAPRA_MAX_STROKE_MM * MM_TO_M),
        );
        const frontSpin_rad = -(wheelAngles?.front_rad ?? 0);
        const rearSpin_rad = -(wheelAngles?.rear_rad ?? 0);
        for (let i = 0; i < parts.length; i += 1) {
          const part = parts[i]!;
          const node = part[1];
          if (node) {
            const name = part[0];
            const motion = pose[name];
            if (name === 'frontWheel' && frontSpin_rad !== 0) {
              const ax = CAPRA_PIVOTS.frontAxle0[0] * MM_TO_M;
              const ay = CAPRA_PIVOTS.frontAxle0[1] * MM_TO_M;
              const c = Math.cos(frontSpin_rad);
              const s = Math.sin(frontSpin_rad);
              node.position.set(
                motion.x * MM_TO_M + ax * (1 - c) + ay * s,
                motion.y * MM_TO_M - ax * s + ay * (1 - c),
                0,
              );
              node.rotation.z = frontSpin_rad;
            } else if (name === 'rearWheel' && rearSpin_rad !== 0) {
              const ax = CAPRA_PIVOTS.axle0[0] * MM_TO_M;
              const ay = CAPRA_PIVOTS.axle0[1] * MM_TO_M;
              const c = Math.cos(rearSpin_rad);
              const s = Math.sin(rearSpin_rad);
              node.position.set(
                motion.x * MM_TO_M + ax * (1 - c) + ay * s,
                motion.y * MM_TO_M - ax * s + ay * (1 - c),
                0,
              );
              node.rotation.z = rearSpin_rad;
            } else {
              node.position.set(motion.x * MM_TO_M, motion.y * MM_TO_M, 0);
              node.rotation.z = motion.angle;
            }
          }
        }
      },
    }),
    [parts, pose, hose, stance],
  );

  return (
    <group
      ref={rootRef}
      position={[0, stance.bbHeight_mm * MM_TO_M, 0]}
      rotation={[0, 0, stance.pitch_rad]}
      name="capra-bike"
    >
      <primitive object={scene} />

      <group
        name="capra-fork-mount"
        position={[CAPRA_FORK_MOUNT.x * MM_TO_M, CAPRA_FORK_MOUNT.y * MM_TO_M, 0]}
        rotation={[0, 0, CAPRA_FORK_MOUNT.angle]}
      >
        <Fox38HybridRig
          ref={forkRef}
          forceCad
          onCadMount={onForkMount}
          damperVariantId={forkSetup.damperVariantId === 'gripX2' ? 'gripX2' : 'grip2'}
          volumeTokens={forkSetup.volumeTokens}
          lscClicksOut={forkSetup.lscClicksOut}
          hscClicksOut={forkSetup.hscClicksOut}
          lsrClicksOut={forkSetup.lsrClicksOut}
          hsrClicksOut={forkSetup.hsrClicksOut}
          cutaway={forkCutaway}
        />
      </group>

      <group
        ref={shockMountRef}
        name="capra-shock-mount"
        position={[CAPRA_SHOCK_MOUNT.x * MM_TO_M, CAPRA_SHOCK_MOUNT.y * MM_TO_M, 0]}
        rotation={[0, 0, CAPRA_SHOCK_MOUNT.angle]}
      >
        {/* Mirrored across the shock: the piggyback sits above, as this frame needs, and the
            dials stay toward the camera */}
        <group scale={[-1, 1, 1]}>
          {shockSetup.platformId === 'superDeluxeCoil' ? (
            <SuperDeluxeCoilHybridRig
              ref={shockRef}
              forceCad
              onCadMount={onShockMount}
              coilRate_lbIn={shockSetup.coilRate_lbIn}
              coilPreloadTurns={shockSetup.coilPreloadTurns}
              hboPosition={shockSetup.hboPosition}
              lscClicksOut={shockSetup.lscClicksOut}
              hscClicksOut={shockSetup.hscClicksOut}
              lsrClicksOut={shockSetup.lsrClicksOut}
            />
          ) : (
            <FloatX2HybridRig
              ref={shockRef}
              forceCad
              onCadMount={onShockMount}
              volumeTokens={shockSetup.volumeTokens}
              lscClicksOut={shockSetup.lscClicksOut}
              hscClicksOut={shockSetup.hscClicksOut}
              lsrClicksOut={shockSetup.lsrClicksOut}
              hsrClicksOut={shockSetup.hsrClicksOut}
              cutaway={shockCutaway}
            />
          )}
        </group>
      </group>
    </group>
  );
});

export const CapraBike = forwardRef<CapraBikeHandle, CapraBikeProps>(function CapraBike(props, ref) {
  if (!canLoadBrowserGlb()) {
    return null;
  }
  return (
    <RigErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <CapraModel ref={ref} {...props} />
      </Suspense>
    </RigErrorBoundary>
  );
});
