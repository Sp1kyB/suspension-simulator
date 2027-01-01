/// <reference types="vite/client" />
/**
 * Hybrid CAD (.glb) + Procedural Suspension Rigs (M7-01, ADR-P3)
 * Loads Draco-compressed CAD shells from /models/*.glb via drei's useGLTF
 * (using local /draco/ decoders for offline reliability) and drives all
 * 60 fps stroke articulation imperatively via ProceduralRigHandle with
 * ZERO React commits and ZERO per-frame heap allocations.
 *
 * Keeps procedural functional subsystems:
 *  - Fox 38: Boost thru-axle, sag O-ring, emissive bottom-out cue, cutaway InstancedMesh token stack
 *  - Float X2: cutaway InstancedMesh EVOL volume token stack, emissive bottom-out cue
 *  - Super Deluxe Coil: zero-GC dynamic helical coil BufferGeometry snapped to CAD collar & cup
 */

import { useGLTF } from '@react-three/drei';
import {
  Component,
  forwardRef,
  type ReactNode,
  Suspense,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import * as THREE from 'three';
import { selectCadModels, useSimConfigStore } from '../../store/useSimConfigStore';
import { FloatX2ProceduralRig, type FloatX2ProceduralRigProps } from './FloatX2ProceduralRig';
import { Fox38ProceduralRig, type Fox38ProceduralRigProps } from './Fox38ProceduralRig';
import {
  clampNumber,
  oRingStroke_m,
  FOX38_DIM,
  RIG_PALETTE,
  SHOCK_230X65_DIM,
  type ProceduralRigHandle,
} from './rigTypes';
import { SuperDeluxeCoilRig, type SuperDeluxeCoilRigProps } from './SuperDeluxeCoilRig';

export const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;
const FOX_FORK_GLB = `${import.meta.env.BASE_URL}models/fox-fork.glb`;
const FLOAT_X2_GLB = `${import.meta.env.BASE_URL}models/float-x2.glb`;
const SUPER_DELUXE_GLB = `${import.meta.env.BASE_URL}models/super-deluxe-coil.glb`;

export const canLoadBrowserGlb = (): boolean =>
  typeof window !== 'undefined' && typeof fetch === 'function';

/** For a host that needs the CAD part itself (the Capra bike) rather than a choice of the two. */
export interface CadHostProps {
  /** Load the CAD model whatever the "Realistic models" switch says, with no procedural stand-in. */
  readonly forceCad?: boolean;
  /** Called with true once the CAD model is on screen, and with false when it leaves. */
  readonly onCadMount?: (mounted: boolean) => void;
}

/** True when the CAD model is wanted (switch or host) and this environment can load the files. */
function useCadModels(forceCad: boolean): boolean {
  const switchedOn = useSimConfigStore(selectCadModels);
  return (switchedOn || forceCad) && canLoadBrowserGlb();
}

function useReportMount(onCadMount: CadHostProps['onCadMount']): void {
  useLayoutEffect(() => {
    onCadMount?.(true);
    return () => onCadMount?.(false);
  }, [onCadMount]);
}

/** Fetches every CAD model. Called only once the switch is on, so nobody else downloads them. */
export function preloadCadModels(): void {
  if (canLoadBrowserGlb()) {
    useGLTF.preload(FOX_FORK_GLB, DRACO_DECODER_PATH);
    useGLTF.preload(FLOAT_X2_GLB, DRACO_DECODER_PATH);
    useGLTF.preload(SUPER_DELUXE_GLB, DRACO_DECODER_PATH);
  }
}

// ============================================================================
// Shared ErrorBoundary + material lifecycle helpers
// ============================================================================

export interface RigErrorBoundaryProps {
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface RigErrorBoundaryState {
  readonly hasError: boolean;
}

export class RigErrorBoundary extends Component<RigErrorBoundaryProps, RigErrorBoundaryState> {
  override state: RigErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RigErrorBoundaryState {
    return { hasError: true };
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function cloneSceneWithUniqueMaterials(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => m.clone());
      } else if (child.material) {
        child.material = child.material.clone();
      }
    }
  });
  return clone;
}

export function disposeClonedMaterials(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (Array.isArray(child.material)) {
        for (const m of child.material) {
          m.dispose();
        }
      } else if (child.material) {
        child.material.dispose();
      }
    }
  });
}

/**
 * Makes the meshes under `root` see-through, and puts back exactly what they had when turned off.
 * Runs on a view change, never during playback.
 */
export function setGroupOpacity(
  root: THREE.Object3D | null | undefined,
  translucent: boolean,
  opacity = 0.28,
): void {
  root?.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) {
      return;
    }
    if (translucent) {
      child.userData.opaqueRenderOrder ??= child.renderOrder;
      child.renderOrder = 2;
    } else if (child.userData.opaqueRenderOrder !== undefined) {
      child.renderOrder = child.userData.opaqueRenderOrder as number;
      delete child.userData.opaqueRenderOrder;
    }
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats as THREE.Material[]) {
      const saved = m.userData.opaqueState as
        | Pick<THREE.Material, 'transparent' | 'opacity' | 'depthWrite'>
        | undefined;
      if (translucent) {
        m.userData.opaqueState ??= {
          transparent: m.transparent,
          opacity: m.opacity,
          depthWrite: m.depthWrite,
        };
        Object.assign(m, { transparent: true, opacity, depthWrite: false });
      } else if (saved) {
        Object.assign(m, saved);
        delete m.userData.opaqueState;
      } else {
        continue;
      }
      m.needsUpdate = true;
    }
  });
}

/** Fraction of a dial's travel turned in from fully open, as a rotation. */
function dialAngle(clicksOut: number, maxClicks: number, sweepTurns: number): number {
  return ((maxClicks - clampNumber(clicksOut, 0, maxClicks)) / maxClicks) * Math.PI * sweepTurns;
}

type DialAngles = Readonly<Record<string, number>>;

const DIAL_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Turns the `dial_*` nodes of a CAD model about their own local Y axis, keeping any tilt they were
 * modelled with. Runs on a setting change, never during playback.
 */
export function applyDialAngles(root: THREE.Object3D, angles: DialAngles): void {
  const turn = new THREE.Quaternion();
  for (const [name, angle] of Object.entries(angles)) {
    const node = root.getObjectByName(name);
    if (node) {
      const rest = (node.userData.dialRest ??= node.quaternion.toArray()) as THREE.QuaternionTuple;
      node.quaternion.fromArray(rest).multiply(turn.setFromAxisAngle(DIAL_AXIS, angle));
    }
  }
}

// ============================================================================
// 1. Fox 38 Hybrid CAD Rig
// ============================================================================

const FORK_MAX_TOKENS = 5;
const FORK_TOKEN_HEIGHT_M = 0.016;
const FORK_TOKEN_TOP_Y_M = -0.042;
const FORK_PISTON_BASE_Y_M = -0.21;
// Measured in fox-fork.glb
const FORK_CAD_LEG_HALF_SPACING_M = 0.0712;
const FORK_CAD_LEG_X_M = 0.0022;
const FORK_CAD_SEAL_TOP_Y_M = -0.2603;
const FORK_CAD_CAP_TOP_Y_M = -0.0115;

const Fox38CadInner = forwardRef<ProceduralRigHandle, Fox38ProceduralRigProps & CadHostProps>(
  function Fox38CadInner(
    {
      damperVariantId,
      volumeTokens,
      lscClicksOut,
      hscClicksOut,
      lsrClicksOut,
      hsrClicksOut,
      cutaway = false,
      position,
      rotation,
      onCadMount,
    },
    ref,
  ) {
    const gltf = useGLTF(FOX_FORK_GLB, DRACO_DECODER_PATH);
    useReportMount(onCadMount);
    const clonedScene = useMemo(() => cloneSceneWithUniqueMaterials(gltf.scene), [gltf.scene]);

    const lowerNodeRef = useRef<THREE.Object3D | null>(null);
    const lowerOverlayRef = useRef<THREE.Group | null>(null);
    const pistonGroupRef = useRef<THREE.Group | null>(null);
    const tokenMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const lastBottomOutRef = useRef(false);
    const oRingRef = useRef<THREE.Group | null>(null);

    const overlayGeos = useMemo(() => {
      const token = new THREE.CylinderGeometry(0.0132, 0.0128, FORK_TOKEN_HEIGHT_M * 0.86, 18);
      const airPiston = new THREE.CylinderGeometry(0.0148, 0.0148, 0.018, 22);
      const airShaft = new THREE.CylinderGeometry(0.0048, 0.0048, 0.32, 14);
      const tokenPip = new THREE.CylinderGeometry(0.011, 0.011, 0.006, 20);
      const x2Collar = new THREE.TorusGeometry(0.0232, 0.0022, 10, 40);
      const sagORing = new THREE.TorusGeometry(0.0205, 0.0024, 10, 24);
      const bottomOutRing = new THREE.TorusGeometry(0.0225, 0.004, 10, 24);
      return { token, airPiston, airShaft, tokenPip, x2Collar, sagORing, bottomOutRing };
    }, []);

    const overlayMats = useMemo(() => {
      const tokenOrange = new THREE.MeshStandardMaterial({
        color: '#ff7a18',
        metalness: 0.12,
        roughness: 0.42,
      });
      const cncSilver = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.88,
        roughness: 0.2,
      });
      const kashima = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.kashimaGold,
        metalness: 0.82,
        roughness: 0.22,
      });
      const rubber = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rubberDark,
        metalness: 0.05,
        roughness: 0.85,
      });
      const bottomOut = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.elastomerAmber,
        metalness: 0.08,
        roughness: 0.52,
        emissive: RIG_PALETTE.zeroColor,
        emissiveIntensity: 0,
      });
      return { tokenOrange, cncSilver, kashima, rubber, bottomOut };
    }, []);

    useEffect(() => {
      const lower = clonedScene.getObjectByName('lower') ?? clonedScene.getObjectByName('fox38-lowers') ?? null;
      if (lower) {
        lower.name = 'fox38-lowers';
      }
      lowerNodeRef.current = lower;
      // Both legs, because the damper side stands in front of the air side in the side view. The
      // crown hides the upper spacers and the lowers hide the air shaft, so they go too
      for (const name of [
        'stanchion_air',
        'fork_upper_KashimaGold',
        'fork_upper_AnodizedBlack',
        'fork_lower_FoxLowersBlack',
      ]) {
        setGroupOpacity(clonedScene.getObjectByName(name), cutaway, 0.26);
      }
    }, [clonedScene, cutaway]);

    useEffect(() => {
      applyDialAngles(clonedScene, {
        dial_lsc: dialAngle(lscClicksOut, damperVariantId === 'gripX2' ? 18 : 16, 1.6),
        dial_hsc: dialAngle(hscClicksOut, 8, 1.4),
        dial_lsr: dialAngle(lsrClicksOut, 16, 1.6),
        dial_hsr: dialAngle(hsrClicksOut, 8, 1.4),
      });
    }, [clonedScene, damperVariantId, lscClicksOut, hscClicksOut, lsrClicksOut, hsrClicksOut]);

    useEffect(() => {
      bottomOutMatRef.current = overlayMats.bottomOut;
      return () => {
        disposeClonedMaterials(clonedScene);
        for (const g of Object.values(overlayGeos)) {
          g.dispose();
        }
        for (const m of Object.values(overlayMats)) {
          m.dispose();
        }
      };
    }, [clonedScene, overlayGeos, overlayMats]);

    useEffect(() => {
      const mesh = tokenMeshRef.current;
      if (!mesh) {
        return;
      }
      const count = Math.round(clampNumber(volumeTokens, 0, FORK_MAX_TOKENS));
      mesh.count = count;
      const mat4 = new THREE.Matrix4();
      for (let i = 0; i < count; i += 1) {
        mat4.makeTranslation(0, FORK_TOKEN_TOP_Y_M - i * FORK_TOKEN_HEIGHT_M, 0);
        mesh.setMatrixAt(i, mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }, [volumeTokens]);

    useImperativeHandle(
      ref,
      () => ({
        applyState(
          stroke_m: number,
          _shaftVel_mps: number,
          bottomOutActive: boolean,
          travelMark_m = stroke_m,
        ) {
          const clamped = clampNumber(stroke_m, -0.015, FOX38_DIM.maxStroke_m + 0.01);
          if (lowerNodeRef.current) {
            lowerNodeRef.current.position.y = clamped;
          }
          if (lowerOverlayRef.current) {
            lowerOverlayRef.current.position.y = clamped;
          }
          if (oRingRef.current) {
            oRingRef.current.position.y = oRingStroke_m(stroke_m, travelMark_m, FOX38_DIM.maxStroke_m);
          }
          if (pistonGroupRef.current) {
            pistonGroupRef.current.position.y = FORK_PISTON_BASE_Y_M + clamped;
          }
          if (bottomOutActive !== lastBottomOutRef.current && bottomOutMatRef.current) {
            lastBottomOutRef.current = bottomOutActive;
            bottomOutMatRef.current.emissive.set(
              bottomOutActive ? RIG_PALETTE.bottomOutEmissive : RIG_PALETTE.zeroColor,
            );
            bottomOutMatRef.current.emissiveIntensity = bottomOutActive ? 1.4 : 0;
          }
        },
      }),
      [],
    );

    const legX = FORK_CAD_LEG_X_M;
    const legZ = FORK_CAD_LEG_HALF_SPACING_M;

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="fox38-procedural-rig"
      >
        <primitive object={clonedScene} />

        {/* Internal cutaway air chamber (visible when cutaway is toggled) */}
        <group position={[legX, 0, -legZ]} visible={cutaway}>
          <instancedMesh
            ref={tokenMeshRef}
            args={[overlayGeos.token, overlayMats.tokenOrange, FORK_MAX_TOKENS]}
            frustumCulled={false}
          />
          <group ref={pistonGroupRef} position={[0, FORK_PISTON_BASE_Y_M, 0]}>
            <mesh geometry={overlayGeos.airPiston} material={overlayMats.cncSilver} />
            <mesh
              geometry={overlayGeos.airShaft}
              material={overlayMats.cncSilver}
              position={[0, -0.16, 0]}
            />
          </group>
        </group>

        {/* External token count: one disc per installed spacer on the air cap */}
        <group name="fox38-token-indicator" position={[legX, FORK_CAD_CAP_TOP_Y_M, -legZ]}>
          {Array.from(
            { length: Math.round(clampNumber(volumeTokens, 0, FORK_MAX_TOKENS)) },
            (_, i) => (
              <mesh
                key={i}
                geometry={overlayGeos.tokenPip}
                material={overlayMats.tokenOrange}
                position={[0, 0.004 + i * 0.009, 0]}
              />
            ),
          )}
        </group>

        {/* GRIP X2 wears a gold collar under its dials; GRIP2 has none */}
        <mesh
          name="fox38-gripx2-collar"
          visible={damperVariantId === 'gripX2'}
          geometry={overlayGeos.x2Collar}
          material={overlayMats.kashima}
          position={[legX, -0.0195, legZ]}
          rotation={[Math.PI * 0.5, 0, 0]}
        />

        {/* Sag O-ring: stays on the stanchion where the seal last pushed it */}
        <group ref={oRingRef} name="fox38-sag-oring">
          <mesh
            geometry={overlayGeos.sagORing}
            material={overlayMats.rubber}
            position={[legX, FORK_CAD_SEAL_TOP_Y_M + 0.0145, legZ]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>

        {/* Emissive bottom-out cue, riding the lowers */}
        <group ref={lowerOverlayRef}>
          <mesh
            geometry={overlayGeos.bottomOutRing}
            material={overlayMats.bottomOut}
            position={[legX, FORK_CAD_SEAL_TOP_Y_M + 0.004, legZ]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>
      </group>
    );
  },
);

export const Fox38HybridRig = forwardRef<ProceduralRigHandle, Fox38ProceduralRigProps & CadHostProps>(
  function Fox38HybridRig(props, ref) {
    const useCad = useCadModels(props.forceCad ?? false);
    const fallback = props.forceCad ? null : <Fox38ProceduralRig ref={ref} {...props} />;
    if (!useCad) {
      return fallback;
    }
    return (
      <RigErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Fox38CadInner ref={ref} {...props} />
        </Suspense>
      </RigErrorBoundary>
    );
  },
);

// ============================================================================
// 2. Fox Float X2 Hybrid CAD Rig
// ============================================================================

const X2_MAX_TOKENS = 4;
const X2_TOKEN_HEIGHT_M = 0.011;
const X2_TOKEN_TOP_Y_M = -0.125;
const X2_CAN_TOP_Y_M = -0.1129; // measured air can lip in float-x2.glb
const X2_ORING_Y_M = X2_CAN_TOP_Y_M + 0.0067; // on the Kashima body, just above the lip cue

const FloatX2CadInner = forwardRef<ProceduralRigHandle, FloatX2ProceduralRigProps & CadHostProps>(
  function FloatX2CadInner(
    {
      volumeTokens,
      lscClicksOut,
      hscClicksOut,
      lsrClicksOut,
      hsrClicksOut,
      cutaway = false,
      position,
      rotation,
      onCadMount,
    },
    ref,
  ) {
    const gltf = useGLTF(FLOAT_X2_GLB, DRACO_DECODER_PATH);
    useReportMount(onCadMount);
    const clonedScene = useMemo(() => cloneSceneWithUniqueMaterials(gltf.scene), [gltf.scene]);

    const lowerNodeRef = useRef<THREE.Object3D | null>(null);
    const lowerOverlayRef = useRef<THREE.Group | null>(null);
    const tokenMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const lastBottomOutRef = useRef(false);
    const oRingRef = useRef<THREE.Group | null>(null);

    const overlayGeos = useMemo(() => {
      const tokenRing = new THREE.TorusGeometry(0.0252, 0.004, 10, 22);
      const bottomOutRing = new THREE.TorusGeometry(0.0208, 0.0022, 10, 36);
      const tokenPip = new THREE.BoxGeometry(0.007, 0.007, 0.007);
      const sagORing = new THREE.TorusGeometry(0.0213, 0.0024, 10, 36);
      return { tokenRing, bottomOutRing, tokenPip, sagORing };
    }, []);

    const overlayMats = useMemo(() => {
      const foxOrange = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxOrange,
        metalness: 0.25,
        roughness: 0.35,
      });
      const bottomOut = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.elastomerAmber,
        metalness: 0.08,
        roughness: 0.52,
        emissive: RIG_PALETTE.zeroColor,
        emissiveIntensity: 0,
      });
      const rubber = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rubberDark,
        metalness: 0.05,
        roughness: 0.85,
      });
      return { foxOrange, bottomOut, rubber };
    }, []);

    useEffect(() => {
      lowerNodeRef.current = clonedScene.getObjectByName('lower') ?? null;
      const airSleeve = clonedScene.getObjectByName('air_sleeve');
      setGroupOpacity(airSleeve, cutaway, 0.28);
    }, [clonedScene, cutaway]);

    useEffect(() => {
      applyDialAngles(clonedScene, {
        dial_lsc: dialAngle(lscClicksOut, 16, 1.6),
        dial_hsc: dialAngle(hscClicksOut, 8, 1.4),
        dial_lsr: dialAngle(lsrClicksOut, 16, 1.6),
        dial_hsr: dialAngle(hsrClicksOut, 8, 1.4),
      });
    }, [clonedScene, lscClicksOut, hscClicksOut, lsrClicksOut, hsrClicksOut]);

    useEffect(() => {
      bottomOutMatRef.current = overlayMats.bottomOut;
      return () => {
        disposeClonedMaterials(clonedScene);
        for (const g of Object.values(overlayGeos)) {
          g.dispose();
        }
        for (const m of Object.values(overlayMats)) {
          m.dispose();
        }
      };
    }, [clonedScene, overlayGeos, overlayMats]);

    useEffect(() => {
      const mesh = tokenMeshRef.current;
      if (!mesh) {
        return;
      }
      const count = Math.round(clampNumber(volumeTokens, 0, X2_MAX_TOKENS));
      mesh.count = count;
      const mat4 = new THREE.Matrix4();
      const rot = new THREE.Matrix4().makeRotationX(Math.PI * 0.5);
      for (let i = 0; i < count; i += 1) {
        mat4.makeTranslation(0, X2_TOKEN_TOP_Y_M - i * X2_TOKEN_HEIGHT_M, 0).multiply(rot);
        mesh.setMatrixAt(i, mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }, [volumeTokens]);

    useImperativeHandle(
      ref,
      () => ({
        applyState(
          stroke_m: number,
          _shaftVel_mps: number,
          bottomOutActive: boolean,
          travelMark_m = stroke_m,
        ) {
          const clamped = clampNumber(stroke_m, -0.008, SHOCK_230X65_DIM.maxStroke_m + 0.004);
          if (lowerNodeRef.current) {
            lowerNodeRef.current.position.y = clamped;
          }
          if (lowerOverlayRef.current) {
            lowerOverlayRef.current.position.y = clamped;
          }
          if (oRingRef.current) {
            oRingRef.current.position.y = oRingStroke_m(
              stroke_m,
              travelMark_m,
              SHOCK_230X65_DIM.maxStroke_m,
            );
          }
          if (bottomOutActive !== lastBottomOutRef.current && bottomOutMatRef.current) {
            lastBottomOutRef.current = bottomOutActive;
            bottomOutMatRef.current.emissive.set(
              bottomOutActive ? RIG_PALETTE.bottomOutEmissive : RIG_PALETTE.zeroColor,
            );
            bottomOutMatRef.current.emissiveIntensity = bottomOutActive ? 1.5 : 0;
          }
        },
      }),
      [],
    );

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="float-x2-hybrid-rig"
      >
        <primitive object={clonedScene} />

        <group ref={oRingRef} name="float-x2-sag-oring">
          <mesh
            geometry={overlayGeos.sagORing}
            material={overlayMats.rubber}
            position={[0, X2_ORING_Y_M, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>

        <group ref={lowerOverlayRef}>
          <instancedMesh
            ref={tokenMeshRef}
            args={[overlayGeos.tokenRing, overlayMats.foxOrange, X2_MAX_TOKENS]}
            visible={cutaway}
            frustumCulled={false}
          />
          <mesh
            geometry={overlayGeos.bottomOutRing}
            material={overlayMats.bottomOut}
            position={[0, X2_CAN_TOP_Y_M + 0.002, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
          {/* External token count: one pip per installed spacer, on the side of the air can */}
          <group name="float-x2-token-indicator">
            {Array.from(
              { length: Math.round(clampNumber(volumeTokens, 0, X2_MAX_TOKENS)) },
              (_, i) => (
                <mesh
                  key={i}
                  geometry={overlayGeos.tokenPip}
                  material={overlayMats.foxOrange}
                  position={[-0.0325, X2_TOKEN_TOP_Y_M - i * X2_TOKEN_HEIGHT_M, 0]}
                />
              ),
            )}
          </group>
        </group>
      </group>
    );
  },
);

export const FloatX2HybridRig = forwardRef<ProceduralRigHandle, FloatX2ProceduralRigProps & CadHostProps>(
  function FloatX2HybridRig(props, ref) {
    const useCad = useCadModels(props.forceCad ?? false);
    const fallback = props.forceCad ? null : <FloatX2ProceduralRig ref={ref} {...props} />;
    if (!useCad) {
      return fallback;
    }
    return (
      <RigErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <FloatX2CadInner ref={ref} {...props} />
        </Suspense>
      </RigErrorBoundary>
    );
  },
);

// ============================================================================
// 3. RockShox Super Deluxe Coil Hybrid CAD Rig (CAD body + dynamic helical coil)
// ============================================================================

const HELIX_TURNS = 7.5;
const AXIAL_SEGS = 140;
const RADIAL_SEGS = 10;
// Measured in super-deluxe-coil.glb. The CAD spring's coils run from 16.5 to 24.9 mm radius.
const COIL_MEAN_RADIUS_M = 0.0212;
const CAD_COIL_TOP_BASE_Y_M = -0.0475; // spring seat on the preload collar
const CAD_COIL_BOT_BASE_Y_M = -0.2048; // spring seat on the retainer cup
const PRELOAD_PITCH_M = 0.001;
const CAD_BODY_BOTTOM_Y_M = -0.1233; // where the shaft enters the damper body

function buildHelixGeometry(): {
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  normals: Float32Array;
} {
  const ringStride = RADIAL_SEGS + 1;
  const vertexCount = (AXIAL_SEGS + 1) * ringStride;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(AXIAL_SEGS * RADIAL_SEGS * 6);

  let ptr = 0;
  for (let i = 0; i < AXIAL_SEGS; i += 1) {
    for (let j = 0; j < RADIAL_SEGS; j += 1) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return { geometry, positions, normals };
}

function updateHelixVertices(
  geometry: THREE.BufferGeometry,
  positions: Float32Array,
  normals: Float32Array,
  topY: number,
  bottomY: number,
  wireRadius: number,
): void {
  const totalAngle = HELIX_TURNS * Math.PI * 2;
  const height = bottomY - topY;
  const dYdT = height / totalAngle;
  const ringStride = RADIAL_SEGS + 1;
  const dPhi = (Math.PI * 2) / RADIAL_SEGS;

  for (let i = 0; i <= AXIAL_SEGS; i += 1) {
    const u = i / AXIAL_SEGS;
    const t = u * totalAngle;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);

    const cx = COIL_MEAN_RADIUS_M * cosT;
    const cy = topY + u * height;
    const cz = COIL_MEAN_RADIUS_M * sinT;

    const tx0 = -COIL_MEAN_RADIUS_M * sinT;
    const ty0 = dYdT;
    const tz0 = COIL_MEAN_RADIUS_M * cosT;
    const tLen = Math.hypot(tx0, ty0, tz0);
    const tx = tx0 / tLen;
    const ty = ty0 / tLen;
    const tz = tz0 / tLen;

    const nx = cosT;
    const ny = 0;
    const nz = sinT;

    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    for (let j = 0; j <= RADIAL_SEGS; j += 1) {
      const phi = j * dPhi;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const rx = cosP * nx + sinP * bx;
      const ry = cosP * ny + sinP * by;
      const rz = cosP * nz + sinP * bz;

      const idx3 = (i * ringStride + j) * 3;
      positions[idx3] = cx + wireRadius * rx;
      positions[idx3 + 1] = cy + wireRadius * ry;
      positions[idx3 + 2] = cz + wireRadius * rz;

      normals[idx3] = rx;
      normals[idx3 + 1] = ry;
      normals[idx3 + 2] = rz;
    }
  }

  (geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  (geometry.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true;
}

const SuperDeluxeCoilCadInner = forwardRef<ProceduralRigHandle, SuperDeluxeCoilRigProps & CadHostProps>(
  function SuperDeluxeCoilCadInner(
    {
      coilRate_lbIn,
      coilPreloadTurns,
      hboPosition,
      lscClicksOut,
      hscClicksOut,
      lsrClicksOut,
      cutaway = false,
      position,
      rotation,
      onCadMount,
    },
    ref,
  ) {
    const gltf = useGLTF(SUPER_DELUXE_GLB, DRACO_DECODER_PATH);
    useReportMount(onCadMount);
    const clonedScene = useMemo(() => cloneSceneWithUniqueMaterials(gltf.scene), [gltf.scene]);

    const lowerNodeRef = useRef<THREE.Object3D | null>(null);
    const preloadNodeRef = useRef<THREE.Object3D | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const lastStrokeRef = useRef(Number.NaN);
    const lastPreloadRef = useRef(Number.NaN);
    const lastWireRef = useRef(Number.NaN);
    const lastBottomOutRef = useRef(false);
    const oRingRef = useRef<THREE.Group | null>(null);

    const coilWireRadius = clampNumber(
      0.004 + ((coilRate_lbIn - 300) / 350) * 0.0008,
      0.0038,
      0.0049,
    );
    const preloadOffset_m = clampNumber(coilPreloadTurns, 0, 6) * PRELOAD_PITCH_M;
    const helix = useMemo(() => buildHelixGeometry(), []);

    const coilMat = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          color: RIG_PALETTE.rockShoxRed,
          metalness: 0.34,
          roughness: 0.28,
        }),
      [],
    );

    const oRing = useMemo(
      () => ({
        geometry: new THREE.CylinderGeometry(0.0158, 0.0158, 0.0035, 28),
        material: new THREE.MeshStandardMaterial({
          color: RIG_PALETTE.frameAccent,
          metalness: 0.1,
          roughness: 0.5,
        }),
      }),
      [],
    );
    useEffect(
      () => () => {
        oRing.geometry.dispose();
        oRing.material.dispose();
      },
      [oRing],
    );

    useEffect(() => {
      lowerNodeRef.current = clonedScene.getObjectByName('lower') ?? null;
      preloadNodeRef.current = clonedScene.getObjectByName('preload_collar') ?? null;

      // Locate bumper mesh material inside lower for emissive bottom-out cue
      let foundBumper: THREE.MeshStandardMaterial | null = null;
      clonedScene.traverse((child) => {
        if (child instanceof THREE.Mesh && child.name === 'bumper') {
          if (child.material instanceof THREE.MeshStandardMaterial) {
            foundBumper = child.material;
          }
        }
      });
      bottomOutMatRef.current = foundBumper;
    }, [clonedScene]);

    useEffect(() => {
      // The damper body is one mesh with the head and reservoir; the shaft shows inside it
      setGroupOpacity(clonedScene.getObjectByName('rs_upper_RsAnodizedBlack'), cutaway, 0.28);
    }, [clonedScene, cutaway]);

    useEffect(() => {
      applyDialAngles(clonedScene, {
        dial_hbo: ((clampNumber(hboPosition, 1, 5) - 1) / 4) * Math.PI * 1.4,
        dial_lsc: dialAngle(lscClicksOut, 4, 1.2),
        dial_hsc: dialAngle(hscClicksOut, 4, 1.2),
        dial_lsr: dialAngle(lsrClicksOut, 20, 1.6),
      });
    }, [clonedScene, hboPosition, lscClicksOut, hscClicksOut, lsrClicksOut]);

    useEffect(() => {
      const stroke = Number.isFinite(lastStrokeRef.current) ? lastStrokeRef.current : 0;
      const topY = CAD_COIL_TOP_BASE_Y_M - preloadOffset_m - coilWireRadius;
      const botY = CAD_COIL_BOT_BASE_Y_M + stroke + coilWireRadius;
      updateHelixVertices(helix.geometry, helix.positions, helix.normals, topY, botY, coilWireRadius);
      lastPreloadRef.current = preloadOffset_m;
      lastWireRef.current = coilWireRadius;
      if (preloadNodeRef.current) {
        preloadNodeRef.current.position.y = -preloadOffset_m;
      }
    }, [helix, preloadOffset_m, coilWireRadius]);

    // The CAD shaft is too dark to read through the body, so it is drawn bright while X-ray is on.
    // Declared before the disposal below, so the model has its own material back when that runs.
    useEffect(() => {
      const shaft = clonedScene.getObjectByName('rs_lower_RsShaftSteel');
      if (!cutaway || !(shaft instanceof THREE.Mesh)) {
        return undefined;
      }
      const original = shaft.material;
      const bright = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.6,
        roughness: 0.3,
      });
      shaft.material = bright;
      return () => {
        shaft.material = original;
        bright.dispose();
      };
    }, [clonedScene, cutaway]);

    useEffect(() => {
      return () => {
        disposeClonedMaterials(clonedScene);
        helix.geometry.dispose();
        coilMat.dispose();
      };
    }, [clonedScene, helix, coilMat]);

    useImperativeHandle(
      ref,
      () => ({
        applyState(
          stroke_m: number,
          _shaftVel_mps: number,
          bottomOutActive: boolean,
          travelMark_m = stroke_m,
        ) {
          const clamped = clampNumber(stroke_m, -0.008, SHOCK_230X65_DIM.maxStroke_m + 0.004);
          if (lowerNodeRef.current) {
            lowerNodeRef.current.position.y = clamped;
          }

          if (oRingRef.current) {
            // On the shaft: moves with the lower eye, left behind by as far as the body pushed it
            oRingRef.current.position.y =
              clamped - oRingStroke_m(stroke_m, travelMark_m, SHOCK_230X65_DIM.maxStroke_m);
          }

          if (
            clamped !== lastStrokeRef.current ||
            preloadOffset_m !== lastPreloadRef.current ||
            coilWireRadius !== lastWireRef.current
          ) {
            lastStrokeRef.current = clamped;
            lastPreloadRef.current = preloadOffset_m;
            lastWireRef.current = coilWireRadius;
            const topY = CAD_COIL_TOP_BASE_Y_M - preloadOffset_m - coilWireRadius;
            const botY = CAD_COIL_BOT_BASE_Y_M + clamped + coilWireRadius;
            updateHelixVertices(
              helix.geometry,
              helix.positions,
              helix.normals,
              topY,
              botY,
              coilWireRadius,
            );
          }

          if (bottomOutActive !== lastBottomOutRef.current && bottomOutMatRef.current) {
            lastBottomOutRef.current = bottomOutActive;
            bottomOutMatRef.current.emissive.set(
              bottomOutActive ? RIG_PALETTE.bottomOutEmissive : RIG_PALETTE.zeroColor,
            );
            bottomOutMatRef.current.emissiveIntensity = bottomOutActive ? 1.5 : 0;
          }
        },
      }),
      [helix, preloadOffset_m, coilWireRadius],
    );

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="super-deluxe-coil-hybrid-rig"
      >
        <primitive object={clonedScene} />
        <group ref={oRingRef} name="rc2t-sag-oring">
          <mesh
            geometry={oRing.geometry}
            material={oRing.material}
            position={[0, CAD_BODY_BOTTOM_Y_M - 0.0018, 0]}
          />
        </group>
        {/* The coil moves every frame but its culling bounds do not, so never cull it */}
        <mesh
          geometry={helix.geometry}
          material={coilMat}
          name="helical-coil-spring"
          frustumCulled={false}
        />
      </group>
    );
  },
);

export const SuperDeluxeCoilHybridRig = forwardRef<ProceduralRigHandle, SuperDeluxeCoilRigProps & CadHostProps>(
  function SuperDeluxeCoilHybridRig(props, ref) {
    const useCad = useCadModels(props.forceCad ?? false);
    const fallback = props.forceCad ? null : <SuperDeluxeCoilRig ref={ref} {...props} />;
    if (!useCad) {
      return fallback;
    }
    return (
      <RigErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <SuperDeluxeCoilCadInner ref={ref} {...props} />
        </Suspense>
      </RigErrorBoundary>
    );
  },
);
