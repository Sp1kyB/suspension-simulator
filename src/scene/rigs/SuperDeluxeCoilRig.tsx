/**
 * Procedural RockShox Super Deluxe Coil Ultimate RC2T (230×65 mm) Rig (M4-01)
 * Local origin (0, 0, 0) at upper eyelet center; shock axis along -Y.
 * Features zero-GC dynamic helical coil BufferGeometry deformation between the
 * preload collar and lower spring retainer cup, plus knurled 5-position HBO dial.
 */

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clampNumber, oRingStroke_m, RIG_PALETTE, SHOCK_230X65_DIM, type ProceduralRigHandle } from './rigTypes';

export interface SuperDeluxeCoilRigProps {
  readonly coilRate_lbIn: number;
  readonly coilPreloadTurns: number;
  readonly hboPosition: number;
  readonly lscClicksOut: number;
  readonly hscClicksOut: number;
  readonly lsrClicksOut: number;
  readonly cutaway?: boolean;
  readonly position?: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
}

// Turns and wire sized so adjacent coils never overlap at full stroke plus maximum preload
const HELIX_TURNS = 5.5;
const AXIAL_SEGS = 140;
const RADIAL_SEGS = 10;
const COIL_MEAN_RADIUS_M = 0.0255;
const COIL_TOP_BASE_Y_M = -0.056;
const COIL_BOT_BASE_Y_M = -0.194;
const PRELOAD_PITCH_M = 0.001; // 1.0 mm per turn
const BODY_TOP_Y_M = -0.036;
const BODY_BOTTOM_Y_M = -0.126;
/** Bumper seat on the retainer cup at zero stroke; with BUMPER_LEN_M it meets the body at 54 mm. */
const BUMPER_SEAT_Y_M = -0.196;
const BUMPER_LEN_M = 0.016;

function buildHelixGeometry(): {
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  normals: Float32Array;
} {
  const ringStride = RADIAL_SEGS + 1;
  const vertexCount = (AXIAL_SEGS + 1) * ringStride;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indexCount = AXIAL_SEGS * RADIAL_SEGS * 6;
  const indices = new Uint32Array(indexCount);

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

/**
 * Analytically update helical coil vertex positions and normals in-place (zero heap allocations)
 * keeping constant circular wire cross-section across arbitrary axial compression.
 */
function updateHelixVertices(
  geometry: THREE.BufferGeometry,
  positions: Float32Array,
  normals: Float32Array,
  topY: number,
  bottomY: number,
  wireRadius: number,
): void {
  const totalAngle = HELIX_TURNS * Math.PI * 2;
  const height = bottomY - topY; // negative (top -> bottom along -Y)
  const dYdT = height / totalAngle;
  const ringStride = RADIAL_SEGS + 1;
  const dPhi = (Math.PI * 2) / RADIAL_SEGS;

  for (let i = 0; i <= AXIAL_SEGS; i += 1) {
    const u = i / AXIAL_SEGS;
    const t = u * totalAngle;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);

    // Centerline point on helix
    const cx = COIL_MEAN_RADIUS_M * cosT;
    const cy = topY + u * height;
    const cz = COIL_MEAN_RADIUS_M * sinT;

    // Unit tangent vector T = normalize((-R sinT, dYdT, R cosT))
    const tx0 = -COIL_MEAN_RADIUS_M * sinT;
    const ty0 = dYdT;
    const tz0 = COIL_MEAN_RADIUS_M * cosT;
    const tLen = Math.hypot(tx0, ty0, tz0);
    const tx = tx0 / tLen;
    const ty = ty0 / tLen;
    const tz = tz0 / tLen;

    // Outward radial normal N = (cosT, 0, sinT)
    const nx = cosT;
    const ny = 0;
    const nz = sinT;

    // Binormal B = T x N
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

  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
}

export const SuperDeluxeCoilRig = forwardRef<ProceduralRigHandle, SuperDeluxeCoilRigProps>(
  function SuperDeluxeCoilRig(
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
    },
    ref,
  ) {
    const lowerShaftGroupRef = useRef<THREE.Group | null>(null);
    const preloadCollarRef = useRef<THREE.Mesh | null>(null);
    const bumperRef = useRef<THREE.Mesh | null>(null);
    const oRingRef = useRef<THREE.Group | null>(null);
    const bottomOutMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const lastStrokeRef = useRef(Number.NaN);
    const lastPreloadRef = useRef(Number.NaN);
    const lastWireRef = useRef(Number.NaN);
    const lastBottomOutRef = useRef(false);

    const coilWireRadius = clampNumber(
      0.0045 + ((coilRate_lbIn - 300) / 350) * 0.001,
      0.0045,
      0.0055,
    );
    const preloadOffset_m = clampNumber(coilPreloadTurns, 0, 6) * PRELOAD_PITCH_M;

    const helix = useMemo(() => buildHelixGeometry(), []);

    const geometries = useMemo(() => {
      const eyelet = new THREE.CylinderGeometry(
        SHOCK_230X65_DIM.eyeletRadius_m,
        SHOCK_230X65_DIM.eyeletRadius_m,
        SHOCK_230X65_DIM.eyeletWidth_m,
        24,
      );
      const eyeletBore = new THREE.CylinderGeometry(
        0.006,
        0.006,
        SHOCK_230X65_DIM.eyeletWidth_m + 0.004,
        16,
      );
      const damperHead = new THREE.BoxGeometry(0.052, 0.032, 0.036);
      const bridge = new THREE.BoxGeometry(0.04, 0.02, 0.024);
      const piggyback = new THREE.CylinderGeometry(0.0145, 0.0145, 0.088, 24);
      const hboKnob = new THREE.CylinderGeometry(0.0156, 0.0156, 0.014, 10);
      const threadedBody = new THREE.CylinderGeometry(
        0.0188,
        0.0188,
        BODY_TOP_Y_M - BODY_BOTTOM_Y_M,
        24,
      );
      const preloadCollar = new THREE.CylinderGeometry(0.032, 0.032, 0.011, 18);
      const shaft = new THREE.CylinderGeometry(0.00635, 0.00635, 0.115, 18); // 12.7 mm shaft
      const retainerCup = new THREE.CylinderGeometry(0.0325, 0.024, 0.012, 24);
      const bumper = new THREE.CylinderGeometry(0.016, 0.0185, BUMPER_LEN_M, 20);
      const dial = new THREE.CylinderGeometry(0.0085, 0.0085, 0.009, 14);
      const dialTab = new THREE.BoxGeometry(0.014, 0.003, 0.003);
      // A washer-like ring, wider than the bumper so a deep mark is not lost inside it
      const sagORing = new THREE.CylinderGeometry(0.0195, 0.0195, 0.0035, 28);

      return {
        eyelet,
        eyeletBore,
        damperHead,
        bridge,
        piggyback,
        hboKnob,
        threadedBody,
        preloadCollar,
        shaft,
        retainerCup,
        bumper,
        dial,
        dialTab,
        sagORing,
      };
    }, []);

    const materials = useMemo(() => {
      const coilRed = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rockShoxRed,
        metalness: 0.3,
        roughness: 0.32,
      });
      const anodizedBlack = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedBlack,
        metalness: 0.68,
        roughness: 0.3,
      });
      const steelDark = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.steelDark,
        metalness: 0.82,
        roughness: 0.24,
      });
      const steelDarkCutaway = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.steelDark,
        metalness: 0.82,
        roughness: 0.24,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      });
      const cncSilver = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.85,
        roughness: 0.22,
      });
      const redDial = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.rockShoxRed,
        metalness: 0.65,
        roughness: 0.28,
      });
      // Light, because a black ring on the black shaft would not show
      const travelMark = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.frameAccent,
        metalness: 0.1,
        roughness: 0.5,
      });
      const bottomOut = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.elastomerAmber,
        metalness: 0.08,
        roughness: 0.52,
        emissive: RIG_PALETTE.zeroColor,
        emissiveIntensity: 0,
      });

      return {
        coilRed,
        anodizedBlack,
        steelDark,
        steelDarkCutaway,
        cncSilver,
        redDial,
        travelMark,
        bottomOut,
      };
    }, []);

    // Initialize helix geometry and keep preload / wire radius synchronized
    useEffect(() => {
      const stroke = Number.isFinite(lastStrokeRef.current) ? lastStrokeRef.current : 0;
      const topY = COIL_TOP_BASE_Y_M - preloadOffset_m;
      const botY = COIL_BOT_BASE_Y_M + stroke;
      updateHelixVertices(helix.geometry, helix.positions, helix.normals, topY, botY, coilWireRadius);
      lastPreloadRef.current = preloadOffset_m;
      lastWireRef.current = coilWireRadius;
      if (preloadCollarRef.current) {
        preloadCollarRef.current.position.y = COIL_TOP_BASE_Y_M - preloadOffset_m + 0.008;
      }
    }, [helix, preloadOffset_m, coilWireRadius]);

    useEffect(() => {
      bottomOutMatRef.current = materials.bottomOut;
      return () => {
        helix.geometry.dispose();
        for (const geo of Object.values(geometries)) {
          geo.dispose();
        }
        for (const mat of Object.values(materials)) {
          mat.dispose();
        }
      };
    }, [helix, geometries, materials]);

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
            oRingRef.current.position.y = -oRingStroke_m(
              stroke_m,
              travelMark_m,
              SHOCK_230X65_DIM.maxStroke_m,
            );
          }
          if (bumperRef.current) {
            // The bumper crushes against the body instead of passing into it
            const room_m = BODY_BOTTOM_Y_M - (BUMPER_SEAT_Y_M + clampedStroke);
            const squash = clampNumber(room_m / BUMPER_LEN_M, 0.05, 1);
            bumperRef.current.scale.y = squash;
            bumperRef.current.position.y = BUMPER_SEAT_Y_M + (squash * BUMPER_LEN_M) / 2;
          }

          if (
            clampedStroke !== lastStrokeRef.current ||
            preloadOffset_m !== lastPreloadRef.current ||
            coilWireRadius !== lastWireRef.current
          ) {
            lastStrokeRef.current = clampedStroke;
            lastPreloadRef.current = preloadOffset_m;
            lastWireRef.current = coilWireRadius;
            const topY = COIL_TOP_BASE_Y_M - preloadOffset_m;
            const botY = COIL_BOT_BASE_Y_M + clampedStroke;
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

    const hboAngle = ((clampNumber(hboPosition, 1, 5) - 1) / 4) * Math.PI * 1.4;
    const lscAngle = ((4 - clampNumber(lscClicksOut, 0, 4)) / 4) * Math.PI * 1.2;
    const hscAngle = ((4 - clampNumber(hscClicksOut, 0, 4)) / 4) * Math.PI * 1.2;
    const lsrAngle = ((20 - clampNumber(lsrClicksOut, 0, 20)) / 20) * Math.PI * 1.6;

    return (
      <group
        position={position ? [position[0], position[1], position[2]] : undefined}
        rotation={rotation ? [rotation[0], rotation[1], rotation[2]] : undefined}
        name="super-deluxe-coil-rig"
      >
        {/* Upper Fixed Assembly */}
        <group name="rc2t-upper">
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
          <mesh
            geometry={geometries.damperHead}
            material={materials.anodizedBlack}
            position={[0.008, -0.022, 0]}
          />
          <mesh
            geometry={geometries.bridge}
            material={materials.anodizedBlack}
            position={[0.032, -0.026, 0]}
          />

          {/* Piggyback Reservoir + Knurled 5-Position HBO Dial */}
          <group position={[0.052, -0.068, 0]}>
            <mesh geometry={geometries.piggyback} material={materials.anodizedBlack} />
            <group position={[0, -0.048, 0]} rotation={[0, hboAngle, 0]}>
              <mesh geometry={geometries.hboKnob} material={materials.cncSilver} />
              <mesh
                geometry={geometries.dialTab}
                material={materials.redDial}
                position={[0, -0.007, 0.005]}
                scale={[0.35, 1.2, 2.2]}
              />
            </group>
            {/* 5-Pos Compression Dials */}
            <group position={[0, 0.044, 0.015]} rotation={[Math.PI * 0.5, hscAngle, 0]}>
              <mesh geometry={geometries.dial} material={materials.cncSilver} />
              <mesh
                geometry={geometries.dialTab}
                material={materials.anodizedBlack}
                position={[0, 0.004, 0]}
              />
            </group>
            <group position={[0, 0.024, 0.015]} rotation={[Math.PI * 0.5, lscAngle, 0]}>
              <mesh geometry={geometries.dial} material={materials.anodizedBlack} />
              <mesh
                geometry={geometries.dialTab}
                material={materials.cncSilver}
                position={[0, 0.004, 0]}
              />
            </group>
          </group>

          {/* LSR Rebound Dial (Red) */}
          <group position={[0.016, -0.02, 0.022]} rotation={[Math.PI * 0.5, lsrAngle, 0]}>
            <mesh geometry={geometries.dial} material={materials.redDial} />
            <mesh
              geometry={geometries.dialTab}
              material={materials.cncSilver}
              position={[0, 0.004, 0]}
            />
          </group>

          {/* Threaded Damper Body & Preload Collar */}
          <mesh
            geometry={geometries.threadedBody}
            material={cutaway ? materials.steelDarkCutaway : materials.steelDark}
            renderOrder={cutaway ? 2 : 0}
            name="rc2t-damper-body"
            position={[0, (BODY_TOP_Y_M + BODY_BOTTOM_Y_M) / 2, 0]}
          />
          <mesh
            ref={preloadCollarRef}
            geometry={geometries.preloadCollar}
            material={materials.anodizedBlack}
            position={[0, COIL_TOP_BASE_Y_M - preloadOffset_m + 0.008, 0]}
          />
        </group>

        {/* Dynamic Helical Coil Spring (zero-GC vertex deformation in applyState) */}
        {/* The coil moves every frame but its culling bounds do not, so never cull it */}
        <mesh
          geometry={helix.geometry}
          material={materials.coilRed}
          name="helical-coil-spring"
          frustumCulled={false}
        />

        {/* Lower Shaft Assembly: translates +stroke_m along local +Y */}
        <group ref={lowerShaftGroupRef} name="rc2t-lower">
          <mesh
            name="rc2t-shaft"
            geometry={geometries.shaft}
            // Bright in X-ray: a black shaft does not read through the body
            material={cutaway ? materials.cncSilver : materials.anodizedBlack}
            position={[0, -0.168, 0]}
          />
          <group ref={oRingRef} name="rc2t-sag-oring">
            <mesh
              geometry={geometries.sagORing}
              material={materials.travelMark}
              position={[0, BODY_BOTTOM_Y_M - 0.0018, 0]}
            />
          </group>
          <mesh
            ref={bumperRef}
            name="rc2t-bumper"
            geometry={geometries.bumper}
            material={materials.bottomOut}
            position={[0, BUMPER_SEAT_Y_M + BUMPER_LEN_M / 2, 0]}
          />
          <mesh
            geometry={geometries.retainerCup}
            material={materials.anodizedBlack}
            position={[0, COIL_BOT_BASE_Y_M - 0.008, 0]}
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
