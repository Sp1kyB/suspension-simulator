/**
 * Procedural Fox Float X2 (230×65 mm) EVOL Twin-Tube Air Shock Rig (M4-01)
 * Local origin (0, 0, 0) at upper eyelet center; shock axis along -Y.
 * Lower eyelet sits at y = -(0.230 - stroke_m).
 * Cutaway-ready EVOL air sleeve with InstancedMesh volume token stack (0..4).
 */

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clampNumber, oRingStroke_m, RIG_PALETTE, SHOCK_230X65_DIM, type ProceduralRigHandle } from './rigTypes';

export interface FloatX2ProceduralRigProps {
  readonly volumeTokens: number;
  readonly lscClicksOut: number;
  readonly hscClicksOut: number;
  readonly lsrClicksOut: number;
  readonly hsrClicksOut: number;
  readonly cutaway?: boolean;
  readonly position?: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
}

const MAX_TOKENS = 4;
const TOKEN_HEIGHT_M = 0.011;
const TOKEN_TOP_Y_M = -0.048;

export const FloatX2ProceduralRig = forwardRef<ProceduralRigHandle, FloatX2ProceduralRigProps>(
  function FloatX2ProceduralRig(
    {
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
    const lowerShaftGroupRef = useRef<THREE.Group | null>(null);
    const tokenMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const oRingRef = useRef<THREE.Group | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const lastBottomOutRef = useRef(false);

    const geometries = useMemo(() => {
      const eyelet = new THREE.CylinderGeometry(
        SHOCK_230X65_DIM.eyeletRadius_m,
        SHOCK_230X65_DIM.eyeletRadius_m,
        SHOCK_230X65_DIM.eyeletWidth_m,
        24,
      );
      const eyeletBore = new THREE.CylinderGeometry(0.006, 0.006, SHOCK_230X65_DIM.eyeletWidth_m + 0.004, 16);
      const headBody = new THREE.BoxGeometry(0.056, 0.03, 0.038);
      const bridgeManifold = new THREE.BoxGeometry(0.044, 0.022, 0.026);
      const piggybackCan = new THREE.CylinderGeometry(0.015, 0.015, 0.092, 24);
      const piggybackCap = new THREE.CylinderGeometry(0.0158, 0.0158, 0.01, 24);

      // Stepped EVOL outer air sleeve
      const airSleeveUpper = new THREE.CylinderGeometry(0.026, 0.026, 0.072, 28);
      const airSleeveStep = new THREE.CylinderGeometry(0.026, 0.0228, 0.016, 28);
      const airSleeveLower = new THREE.CylinderGeometry(0.0228, 0.0228, 0.038, 28);
      const sleeveRing = new THREE.TorusGeometry(0.0262, 0.0022, 10, 28);

      // Volume spacer rings inside sleeve
      const tokenRing = new THREE.TorusGeometry(0.0185, 0.0042, 10, 22);

      // Inner Kashima damper body (translates +stroke_m with lower eyelet)
      const innerBody = new THREE.CylinderGeometry(0.0175, 0.0175, 0.096, 28);
      const lowerHead = new THREE.CylinderGeometry(0.0185, 0.0155, 0.022, 24);
      const sagORing = new THREE.TorusGeometry(0.019, 0.0025, 10, 24);
      const bumper = new THREE.CylinderGeometry(0.018, 0.0195, 0.013, 22);

      // Dials
      const dialOuter = new THREE.CylinderGeometry(0.0095, 0.0095, 0.008, 16);
      const dialInner = new THREE.CylinderGeometry(0.0052, 0.0052, 0.01, 14);
      const dialPointer = new THREE.BoxGeometry(0.015, 0.003, 0.003);
      // One-sided tick, so a low-speed dial's angle is unambiguous through its whole sweep
      const dialTick = new THREE.BoxGeometry(0.0046, 0.0016, 0.0016);
      const tokenPip = new THREE.BoxGeometry(0.007, 0.007, 0.007);

      return {
        eyelet,
        eyeletBore,
        headBody,
        bridgeManifold,
        piggybackCan,
        piggybackCap,
        airSleeveUpper,
        airSleeveStep,
        airSleeveLower,
        sleeveRing,
        tokenRing,
        innerBody,
        lowerHead,
        sagORing,
        bumper,
        dialOuter,
        dialInner,
        dialPointer,
        dialTick,
        tokenPip,
      };
    }, []);

    const materials = useMemo(() => {
      const kashima = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.kashimaGold,
        metalness: 0.84,
        roughness: 0.2,
      });
      const anodizedBlack = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedBlack,
        metalness: 0.68,
        roughness: 0.3,
      });
      const airSleeve = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedCharcoal,
        metalness: 0.6,
        roughness: 0.34,
      });
      const airSleeveCutaway = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedCharcoal,
        metalness: 0.6,
        roughness: 0.34,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      });
      const cncSilver = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.85,
        roughness: 0.22,
      });
      const foxOrange = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxOrange,
        metalness: 0.25,
        roughness: 0.35,
      });
      const foxBlue = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.foxBlue,
        metalness: 0.72,
        roughness: 0.26,
      });
      const redDial = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rockShoxRed,
        metalness: 0.68,
        roughness: 0.28,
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

      return {
        kashima,
        anodizedBlack,
        airSleeve,
        airSleeveCutaway,
        cncSilver,
        foxOrange,
        foxBlue,
        redDial,
        rubber,
        bottomOut,
      };
    }, []);

    useEffect(() => {
      bottomOutMatRef.current = materials.bottomOut;
      return () => {
        for (const mat of Object.values(materials)) {
          mat.dispose();
        }
      };
    }, [materials]);

    useEffect(() => {
      return () => {
        for (const geo of Object.values(geometries)) {
          geo.dispose();
        }
      };
    }, [geometries]);

    useEffect(() => {
      const mesh = tokenMeshRef.current;
      if (!mesh) {
        return;
      }
      const count = Math.round(clampNumber(volumeTokens, 0, MAX_TOKENS));
      mesh.count = count;
      const mat4 = new THREE.Matrix4();
      const rot = new THREE.Matrix4().makeRotationX(Math.PI * 0.5);
      for (let i = 0; i < count; i += 1) {
        mat4.makeTranslation(0, TOKEN_TOP_Y_M - i * TOKEN_HEIGHT_M, 0).multiply(rot);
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
          const clampedStroke = clampNumber(stroke_m, -0.008, SHOCK_230X65_DIM.maxStroke_m + 0.004);
          if (lowerShaftGroupRef.current) {
            lowerShaftGroupRef.current.position.y = clampedStroke;
          }
          if (oRingRef.current) {
            // On the moving body, so it slides down it by as far as the sleeve seal has pushed it
            oRingRef.current.position.y = -oRingStroke_m(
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

    const hscAngle = ((8 - clampNumber(hscClicksOut, 0, 8)) / 8) * Math.PI * 1.4;
    const lscAngle = ((16 - clampNumber(lscClicksOut, 0, 16)) / 16) * Math.PI * 1.6;
    const hsrAngle = ((8 - clampNumber(hsrClicksOut, 0, 8)) / 8) * Math.PI * 1.4;
    const lsrAngle = ((16 - clampNumber(lsrClicksOut, 0, 16)) / 16) * Math.PI * 1.6;

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="float-x2-procedural-rig"
      >
        {/* Upper Fixed Assembly */}
        <group name="float-x2-upper">
          {/* Upper Eyelet at (0, 0, 0) */}
          <mesh
            geometry={geometries.eyelet}
            material={materials.anodizedBlack}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
          <mesh
            geometry={geometries.eyeletBore}
            material={materials.cncSilver}
            rotation={[Math.PI * 0.5, 0, 0]}
          />

          {/* Main Head & Bridge to Piggyback */}
          <mesh
            geometry={geometries.headBody}
            material={materials.anodizedBlack}
            position={[0.008, -0.022, 0]}
          />
          <mesh
            geometry={geometries.bridgeManifold}
            material={materials.anodizedBlack}
            position={[0.032, -0.026, 0]}
          />

          {/* Piggyback EVOL Reservoir (+X side) */}
          <group position={[0.052, -0.068, 0]}>
            <mesh geometry={geometries.piggybackCan} material={materials.anodizedBlack} />
            <mesh
              geometry={geometries.piggybackCap}
              material={materials.foxOrange}
              position={[0, -0.048, 0]}
            />
            {/* HSC (Blue outer) / LSC (Black inner) Compression Dials */}
            <group position={[0, 0.048, 0.015]} rotation={[Math.PI * 0.5, hscAngle, 0]}>
              <mesh geometry={geometries.dialOuter} material={materials.foxBlue} />
              <mesh
                geometry={geometries.dialPointer}
                material={materials.cncSilver}
                position={[0, 0.004, 0]}
              />
            </group>
            <group position={[0, 0.048, 0.022]} rotation={[Math.PI * 0.5, lscAngle, 0]}>
              <mesh geometry={geometries.dialInner} material={materials.anodizedBlack} />
              <mesh
                name="float-x2-lsc-pointer"
                geometry={geometries.dialTick}
                material={materials.cncSilver}
                position={[0.0028, 0.0056, 0]}
              />
            </group>
          </group>

          {/* HSR / LSR Rebound Dials on Lower Head Collar */}
          <group position={[0.018, -0.02, 0.022]} rotation={[Math.PI * 0.5, hsrAngle, 0]}>
            <mesh geometry={geometries.dialOuter} material={materials.redDial} />
            <mesh
              geometry={geometries.dialPointer}
              material={materials.cncSilver}
              position={[0, 0.004, 0]}
            />
          </group>
          <group position={[0.018, -0.02, 0.029]} rotation={[Math.PI * 0.5, lsrAngle, 0]}>
            <mesh geometry={geometries.dialInner} material={materials.anodizedBlack} />
            <mesh
              name="float-x2-lsr-pointer"
              geometry={geometries.dialTick}
              material={materials.cncSilver}
              position={[0.0028, 0.0056, 0]}
            />
          </group>

          {/* Internal EVOL Volume Spacer Token Stack (InstancedMesh, up to 4 rings) */}
          <instancedMesh
            ref={tokenMeshRef}
            args={[geometries.tokenRing, materials.foxOrange, MAX_TOKENS]}
            frustumCulled={false}
          />

          {/* External token count: one pip per installed spacer, readable without a cutaway */}
          <group name="float-x2-token-indicator">
            {Array.from({ length: Math.round(clampNumber(volumeTokens, 0, MAX_TOKENS)) }, (_, i) => (
              <mesh
                key={i}
                geometry={geometries.tokenPip}
                material={materials.foxOrange}
                position={[-0.032, -0.052 - i * TOKEN_HEIGHT_M, 0]}
              />
            ))}
          </group>

          {/* Stepped Outer EVOL Air Sleeve */}
          <mesh
            geometry={geometries.airSleeveUpper}
            material={cutaway ? materials.airSleeveCutaway : materials.airSleeve}
            position={[0, -0.068, 0]}
            renderOrder={cutaway ? 2 : 0}
          />
          <mesh
            geometry={geometries.airSleeveStep}
            material={cutaway ? materials.airSleeveCutaway : materials.airSleeve}
            position={[0, -0.112, 0]}
            renderOrder={cutaway ? 2 : 0}
          />
          <mesh
            geometry={geometries.airSleeveLower}
            material={cutaway ? materials.airSleeveCutaway : materials.airSleeve}
            position={[0, -0.138, 0]}
            renderOrder={cutaway ? 2 : 0}
          />
          <mesh
            geometry={geometries.sleeveRing}
            material={materials.foxOrange}
            position={[0, -0.044, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>

        {/* Lower Telescoping Shaft Assembly: translates +stroke_m along local +Y */}
        <group ref={lowerShaftGroupRef} name="float-x2-lower">
          <mesh
            geometry={geometries.innerBody}
            material={materials.kashima}
            position={[0, -0.168, 0]}
          />
          <group ref={oRingRef} name="float-x2-sag-oring">
            <mesh
              geometry={geometries.sagORing}
              material={materials.rubber}
              position={[0, -0.1605, 0]}
              rotation={[Math.PI * 0.5, 0, 0]}
            />
          </group>
          <mesh
            geometry={geometries.bumper}
            material={materials.bottomOut}
            position={[0, -0.205, 0]}
          />
          <mesh
            geometry={geometries.lowerHead}
            material={materials.anodizedBlack}
            position={[0, -0.214, 0]}
          />
          {/* Lower Eyelet at exact (0, -0.230, 0) when stroke = 0 */}
          <mesh
            geometry={geometries.eyelet}
            material={materials.anodizedBlack}
            position={[0, -SHOCK_230X65_DIM.eyeToEye0_m, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
          <mesh
            geometry={geometries.eyeletBore}
            material={materials.cncSilver}
            position={[0, -SHOCK_230X65_DIM.eyeToEye0_m, 0]}
            rotation={[Math.PI * 0.5, 0, 0]}
          />
        </group>
      </group>
    );
  },
);
