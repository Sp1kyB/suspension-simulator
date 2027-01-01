/**
 * Procedural Fox 38 (170 mm) Fork Rig (M4-01)
 * Local origin (0, 0, 0) at crown-steerer junction; fork axis points along -Y.
 * Cutaway-ready internal air chamber with InstancedMesh volume token stack (0..5).
 * Zero React state updates inside applyState().
 */

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clampNumber, oRingStroke_m, FOX38_DIM, RIG_PALETTE, type ProceduralRigHandle } from './rigTypes';

export interface Fox38ProceduralRigProps {
  readonly damperVariantId: 'grip2' | 'gripX2';
  readonly volumeTokens: number;
  readonly lscClicksOut: number;
  readonly hscClicksOut: number;
  readonly lsrClicksOut: number;
  readonly hsrClicksOut: number;
  readonly cutaway?: boolean;
  readonly position?: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
}

const MAX_TOKENS = 5;
const TOKEN_HEIGHT_M = 0.016;
const TOKEN_RADIUS_M = 0.0138;
const TOKEN_TOP_Y_M = -0.042;
const PISTON_BASE_Y_M = -0.21;
const AIR_SHAFT_LEN_M = 0.34;
const BOTTOM_OUT_RING_Y_M = -0.222;
const LOWER_LEG_TOP_Y_M = -0.228;
/** Sag O-ring at top-out: resting on the bottom-out cue above the wiper seal. */
const SAG_ORING_Y_M = -0.201;
const LOWER_LEG_LEN_M = FOX38_DIM.axleToCrown0_m + LOWER_LEG_TOP_Y_M - 0.005;
// Flattened brake arch: clears the 372 mm tyre below it and the crown at 170 mm of travel
const ARCH_CENTRE_Y_M = -0.252;
const ARCH_FLATTEN = 0.8;
/** Underside of the damper-side lower leg, where the rebound dials sit. */
const REBOUND_DIAL_Y_M = -FOX38_DIM.axleToCrown0_m - 0.026;

/** Crown bridge: widest span runs along Z, the lateral axis the two stanchions sit on. */
export function createCrownBridgeGeometry(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(0.048, 0.036, FOX38_DIM.stanchionHalfSpacing_m * 2 + 0.044);
}

export const Fox38ProceduralRig = forwardRef<ProceduralRigHandle, Fox38ProceduralRigProps>(
  function Fox38ProceduralRig(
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
    },
    ref,
  ) {
    const lowerGroupRef = useRef<THREE.Group | null>(null);
    const pistonGroupRef = useRef<THREE.Group | null>(null);
    const tokenMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const oRingRef = useRef<THREE.Group | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const currentStrokeRef = useRef(0);
    const lastBottomOutRef = useRef(false);

    const geometries = useMemo(() => {
      const steerer = new THREE.CylinderGeometry(
        FOX38_DIM.steererRadiusTop_m,
        FOX38_DIM.steererRadiusBot_m,
        FOX38_DIM.steererLength_m,
        24,
      );
      const crownBridge = createCrownBridgeGeometry();
      const crownBoss = new THREE.CylinderGeometry(0.025, 0.027, 0.044, 24);
      const stanchion = new THREE.CylinderGeometry(
        FOX38_DIM.stanchionRadius_m,
        FOX38_DIM.stanchionRadius_m,
        0.37,
        28,
      );
      const airCap = new THREE.CylinderGeometry(0.0195, 0.0205, 0.016, 6);
      const damperBaseCap = new THREE.CylinderGeometry(0.0205, 0.0215, 0.018, 24);
      const damperDialOuter = new THREE.CylinderGeometry(0.016, 0.016, 0.01, 20);
      const damperDialInner = new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 16);
      const dialTab = new THREE.BoxGeometry(0.028, 0.005, 0.005);
      const variantRing = new THREE.TorusGeometry(0.0208, 0.0022, 10, 28);
      // GRIP X2: wider, taller octagonal cap with a heavy collar
      const x2Cap = new THREE.CylinderGeometry(0.025, 0.025, 0.022, 8);
      const x2Collar = new THREE.TorusGeometry(0.0255, 0.0038, 10, 8);
      const tokenPip = new THREE.CylinderGeometry(0.011, 0.011, 0.006, 16);

      // Internal air chamber parts (cutaway-ready)
      const airShaft = new THREE.CylinderGeometry(0.005, 0.005, AIR_SHAFT_LEN_M, 16);
      const airPiston = new THREE.CylinderGeometry(0.0155, 0.0155, 0.018, 24);
      const token = new THREE.CylinderGeometry(
        TOKEN_RADIUS_M,
        TOKEN_RADIUS_M * 0.96,
        TOKEN_HEIGHT_M * 0.88,
        18,
      );

      // Lowers
      const lowerLeg = new THREE.CylinderGeometry(
        FOX38_DIM.lowerRadius_m,
        FOX38_DIM.lowerRadius_m * 0.92,
        LOWER_LEG_LEN_M,
        24,
      );
      const archTop = new THREE.TorusGeometry(0.065, 0.008, 12, 24, Math.PI);
      const wiperSeal = new THREE.CylinderGeometry(0.0252, 0.0258, 0.014, 24);
      const sagORing = new THREE.TorusGeometry(0.0195, 0.0024, 10, 24);
      const bottomOutRing = new THREE.TorusGeometry(0.0218, 0.0042, 10, 24);
      const dropout = new THREE.BoxGeometry(0.068, 0.056, 0.03);
      const boostAxle = new THREE.CylinderGeometry(0.0075, 0.0075, FOX38_DIM.axleWidth_m, 20);
      const axleFlange = new THREE.CylinderGeometry(0.015, 0.015, 0.012, 20);

      return {
        steerer,
        crownBridge,
        crownBoss,
        stanchion,
        airCap,
        damperBaseCap,
        damperDialOuter,
        damperDialInner,
        dialTab,
        variantRing,
        x2Cap,
        x2Collar,
        tokenPip,
        airShaft,
        airPiston,
        token,
        lowerLeg,
        archTop,
        wiperSeal,
        sagORing,
        bottomOutRing,
        dropout,
        boostAxle,
        axleFlange,
      };
    }, []);

    const materials = useMemo(() => {
      const kashima = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.kashimaGold,
        metalness: 0.82,
        roughness: 0.22,
      });
      const kashimaCutaway = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.kashimaGold,
        metalness: 0.72,
        roughness: 0.28,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const foxOrange = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxOrange,
        metalness: 0.22,
        roughness: 0.34,
      });
      // Lowers in X-ray, so the air shaft shows inside them
      const foxOrangeCutaway = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxOrange,
        metalness: 0.22,
        roughness: 0.34,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const anodizedBlack = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedBlack,
        metalness: 0.65,
        roughness: 0.32,
      });
      const foxBlue = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxBlue,
        metalness: 0.7,
        roughness: 0.26,
      });
      const cncSilver = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.85,
        roughness: 0.2,
      });
      const rubber = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rubberDark,
        metalness: 0.05,
        roughness: 0.85,
      });
      const tokenOrange = new THREE.MeshStandardMaterial({
        color: '#ff7a18',
        metalness: 0.1,
        roughness: 0.45,
      });
      const reboundRed = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rockShoxRed,
        metalness: 0.68,
        roughness: 0.28,
      });
      const bottomOut = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.elastomerAmber,
        metalness: 0.08,
        roughness: 0.55,
        emissive: RIG_PALETTE.zeroColor,
        emissiveIntensity: 0,
      });

      return {
        kashima,
        kashimaCutaway,
        foxOrange,
        foxOrangeCutaway,
        anodizedBlack,
        foxBlue,
        cncSilver,
        rubber,
        tokenOrange,
        reboundRed,
        bottomOut,
      };
    }, []);

    // Dispose manually created Three.js resources on unmount
    useEffect(() => {
      bottomOutMatRef.current = materials.bottomOut;
      return () => {
        for (const geo of Object.values(geometries)) {
          geo.dispose();
        }
        for (const mat of Object.values(materials)) {
          mat.dispose();
        }
      };
    }, [geometries, materials]);

    // Populate InstancedMesh volume token stack whenever volumeTokens changes (0 per-frame allocs)
    useEffect(() => {
      const mesh = tokenMeshRef.current;
      if (!mesh) {
        return;
      }
      const clampedCount = Math.round(clampNumber(volumeTokens, 0, MAX_TOKENS));
      mesh.count = clampedCount;
      const mat4 = new THREE.Matrix4();
      for (let i = 0; i < clampedCount; i += 1) {
        const y = TOKEN_TOP_Y_M - i * TOKEN_HEIGHT_M;
        mat4.makeTranslation(0, y, 0);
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
          const clampedStroke = clampNumber(stroke_m, -0.015, FOX38_DIM.maxStroke_m + 0.01);
          currentStrokeRef.current = clampedStroke;

          if (lowerGroupRef.current) {
            lowerGroupRef.current.position.y = clampedStroke;
          }
          if (oRingRef.current) {
            oRingRef.current.position.y = oRingStroke_m(stroke_m, travelMark_m, FOX38_DIM.maxStroke_m);
          }
          if (pistonGroupRef.current) {
            pistonGroupRef.current.position.y = PISTON_BASE_Y_M + clampedStroke;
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

    const maxLsc = damperVariantId === 'gripX2' ? 18 : 16;
    const lscAngle = ((maxLsc - clampNumber(lscClicksOut, 0, maxLsc)) / maxLsc) * Math.PI * 1.6;
    const hscAngle = ((8 - clampNumber(hscClicksOut, 0, 8)) / 8) * Math.PI * 1.4;
    const lsrAngle = ((16 - clampNumber(lsrClicksOut, 0, 16)) / 16) * Math.PI * 1.6;
    const hsrAngle = ((8 - clampNumber(hsrClicksOut, 0, 8)) / 8) * Math.PI * 1.4;
    const isX2 = damperVariantId === 'gripX2';
    const legX = FOX38_DIM.stanchionHalfSpacing_m;

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="fox38-procedural-rig"
      >
        {/* Upper Assembly: Steerer, Crown, Stanchions, Top Caps & Internal Air Chamber */}
        <group name="fox38-upper">
          <mesh
            geometry={geometries.steerer}
            material={materials.anodizedBlack}
            position={[0, FOX38_DIM.steererLength_m * 0.5 + 0.012, 0]}
          />
          <mesh
            geometry={geometries.crownBridge}
            material={materials.anodizedBlack}
            position={[0, 0, 0]}
          />
          <mesh
            geometry={geometries.crownBoss}
            material={materials.anodizedBlack}
            position={[0, 0, -legX]}
          />
          <mesh
            geometry={geometries.crownBoss}
            material={materials.anodizedBlack}
            position={[0, 0, legX]}
          />

          {/* Left Leg (Air Side, z = -legX) — Cutaway-Ready Stanchion */}
          <group position={[0, 0, -legX]}>
            <mesh
              geometry={geometries.stanchion}
              material={cutaway ? materials.kashimaCutaway : materials.kashima}
              position={[0, -0.185, 0]}
              renderOrder={cutaway ? 2 : 0}
            />
            <mesh
              geometry={geometries.airCap}
              material={materials.anodizedBlack}
              position={[0, 0.029, 0]}
            />
            <mesh
              geometry={geometries.variantRing}
              material={materials.foxBlue}
              position={[0, 0.022, 0]}
              rotation={[Math.PI * 0.5, 0, 0]}
            />

            {/* Internal Volume Token Stack (InstancedMesh, up to 5 Fox 10cc tokens) */}
            <instancedMesh
              ref={tokenMeshRef}
              args={[geometries.token, materials.tokenOrange, MAX_TOKENS]}
              frustumCulled={false}
            />

            {/* External token count: one disc per installed spacer above the air cap */}
            <group name="fox38-token-indicator" position={[0.022, 0, 0]}>
              {Array.from(
                { length: Math.round(clampNumber(volumeTokens, 0, MAX_TOKENS)) },
                (_, i) => (
                  <mesh
                    key={i}
                    geometry={geometries.tokenPip}
                    material={materials.tokenOrange}
                    position={[0, 0.043 + i * 0.009, 0]}
                  />
                ),
              )}
            </group>

            {/* Internal Air Piston & Shaft */}
            <group ref={pistonGroupRef} position={[0, PISTON_BASE_Y_M, 0]}>
              <mesh geometry={geometries.airPiston} material={materials.cncSilver} />
              <mesh
                geometry={geometries.airShaft}
                material={materials.cncSilver}
                position={[0, -AIR_SHAFT_LEN_M * 0.5, 0]}
              />
            </group>
          </group>

          {/* Right Leg (Damper Side, z = +legX) — GRIP2 vs GRIP X2 Top Cap. Its stanchion goes
              see-through too: it stands in front of the air side in the side view */}
          <group position={[0, 0, legX]}>
            <mesh
              geometry={geometries.stanchion}
              material={cutaway ? materials.kashimaCutaway : materials.kashima}
              position={[0, -0.185, 0]}
              renderOrder={cutaway ? 2 : 0}
            />
            {/* GRIP2: round black cap with blue ring. GRIP X2: wide octagonal cap, gold collar */}
            <mesh
              name="fox38-damper-cap"
              geometry={isX2 ? geometries.x2Cap : geometries.damperBaseCap}
              material={materials.anodizedBlack}
              position={[0, 0.029, 0]}
            />
            <mesh
              geometry={isX2 ? geometries.x2Collar : geometries.variantRing}
              material={isX2 ? materials.kashima : materials.foxBlue}
              position={[0, isX2 ? 0.038 : 0.021, 0]}
              rotation={[Math.PI * 0.5, 0, 0]}
            />
            {/* HSC Outer Dial (Blue) */}
            <group position={[0, 0.04, 0]} rotation={[0, hscAngle, 0]}>
              <mesh geometry={geometries.damperDialOuter} material={materials.foxBlue} />
              <mesh
                geometry={geometries.dialTab}
                material={materials.cncSilver}
                position={[0, 0.004, 0]}
              />
            </group>
            {/* LSC Inner Dial (Black) */}
            <group position={[0, 0.048, 0]} rotation={[0, lscAngle, 0]}>
              <mesh geometry={geometries.damperDialInner} material={materials.anodizedBlack} />
              <mesh
                geometry={geometries.dialTab}
                material={damperVariantId === 'gripX2' ? materials.kashima : materials.cncSilver}
                position={[0, 0.005, 0]}
                scale={[0.55, 1, 0.9]}
              />
            </group>
          </group>
        </group>

        {/* Sag O-ring: stays on the stanchion where the seal last pushed it */}
        <group ref={oRingRef} name="fox38-sag-oring">
          <mesh
            geometry={geometries.sagORing}
            material={materials.rubber}
            position={[0, SAG_ORING_Y_M, legX]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>

        {/* Lower Assembly: Translates +stroke_m along local +Y in applyState() */}
        <group ref={lowerGroupRef} name="fox38-lowers">
          {/* Left & Right Orange Lowers */}
          <mesh
            geometry={geometries.lowerLeg}
            material={cutaway ? materials.foxOrangeCutaway : materials.foxOrange}
            renderOrder={cutaway ? 2 : 0}
            position={[0.006, LOWER_LEG_TOP_Y_M - LOWER_LEG_LEN_M * 0.5, -legX]}
          />
          <mesh
            geometry={geometries.lowerLeg}
            material={cutaway ? materials.foxOrangeCutaway : materials.foxOrange}
            renderOrder={cutaway ? 2 : 0}
            position={[0.006, LOWER_LEG_TOP_Y_M - LOWER_LEG_LEN_M * 0.5, legX]}
          />

          {/* Horseshoe Brake Arch */}
          <mesh
            name="fox38-brake-arch"
            geometry={geometries.archTop}
            material={cutaway ? materials.foxOrangeCutaway : materials.foxOrange}
            renderOrder={cutaway ? 2 : 0}
            position={[0.024, ARCH_CENTRE_Y_M, 0]}
            rotation={[0, Math.PI * 0.5, 0]}
            scale={[1, ARCH_FLATTEN, 1]}
          />

          {/* Dust Wiper Seals */}
          <mesh
            geometry={geometries.wiperSeal}
            material={materials.rubber}
            position={[0, LOWER_LEG_TOP_Y_M + 0.006, -legX]}
          />
          <mesh
            geometry={geometries.wiperSeal}
            material={materials.rubber}
            position={[0, LOWER_LEG_TOP_Y_M + 0.006, legX]}
          />

          {/* MCU Bottom-Out Cue */}
          <mesh
            geometry={geometries.bottomOutRing}
            material={materials.bottomOut}
            position={[0, BOTTOM_OUT_RING_Y_M + 0.014, legX]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />

          {/* HSR (outer, red) / LSR (inner, black) rebound dials under the damper leg */}
          <group
            name="fox38-hsr-dial"
            position={[0.006, REBOUND_DIAL_Y_M, legX]}
            rotation={[0, hsrAngle, 0]}
          >
            <mesh geometry={geometries.damperDialOuter} material={materials.reboundRed} />
            <mesh
              geometry={geometries.dialTab}
              material={materials.cncSilver}
              position={[0, -0.005, 0]}
            />
          </group>
          <group
            name="fox38-lsr-dial"
            position={[0.006, REBOUND_DIAL_Y_M - 0.008, legX]}
            rotation={[0, lsrAngle, 0]}
          >
            <mesh geometry={geometries.damperDialInner} material={materials.anodizedBlack} />
            {/* One-sided pointer: the dial sweeps past half a turn */}
            <mesh
              geometry={geometries.dialTab}
              material={materials.cncSilver}
              position={[0.0042, -0.006, 0]}
              scale={[0.3, 0.6, 0.6]}
            />
          </group>

          {/* Dropouts & 15x110 Boost Thru-Axle at exact (AXLE_OFFSET, -AXLE_TO_CROWN_0, 0) */}
          <mesh
            geometry={geometries.dropout}
            material={materials.anodizedBlack}
            position={[FOX38_DIM.axleOffset_m * 0.65, -FOX38_DIM.axleToCrown0_m + 0.008, -legX]}
          />
          <mesh
            geometry={geometries.dropout}
            material={materials.anodizedBlack}
            position={[FOX38_DIM.axleOffset_m * 0.65, -FOX38_DIM.axleToCrown0_m + 0.008, legX]}
          />
          <mesh
            geometry={geometries.boostAxle}
            material={materials.anodizedBlack}
            position={[FOX38_DIM.axleOffset_m, -FOX38_DIM.axleToCrown0_m, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
          <mesh
            geometry={geometries.axleFlange}
            material={materials.cncSilver}
            position={[
              FOX38_DIM.axleOffset_m,
              -FOX38_DIM.axleToCrown0_m,
              FOX38_DIM.axleWidth_m * 0.5,
            ]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>
      </group>
    );
  },
);
