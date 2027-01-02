/**
 * Articulated Full-Bike Enduro 3D Rig (M4-02)
 * Driven imperatively inside R3F useFrame via FullBikeRigHandle.applyPose()
 * with ZERO React commits and ZERO per-frame allocations.
 *
 * Grounding: Both 29er (R_f=372 / R_r=372 mm) and Mullet (R_f=372 / R_r=353 mm)
 * wheels sit flush on Y = 0 at unloaded s = 0, with Y_bb0 = 0.344 m.
 * Rear 4-bar linkage tracks exact HorstLinkPivots from horstLinkSolver (zero detachment).
 */

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { computeRiderFrameLever_m } from '../../physics/components/riderBody';
import { getFrameGeometry } from '../../physics/constants/frameGeometry';
import { FRAME_CG_X_M } from '../../physics/constants/oemSpecs';
import { getHorstLinkLut } from '../../physics/kinematics/horstLinkSolver';
import { getDefaultTuningForPlatform } from '../../data/models';
import { selectStudioLook, useSimConfigStore } from '../../store/useSimConfigStore';
import type { PlaybackFrameView } from '../../telemetry/playbackController';
import type {
  DamperVariantId,
  SuspensionPlatformId,
  SuspensionTuningParams,
  WheelSetupId,
} from '../../types/contracts';
import {
  FloatX2HybridRig,
  Fox38HybridRig,
  SuperDeluxeCoilHybridRig,
} from './CadSuspensionRigs';
import { CapraBike, type CapraBikeHandle } from './CapraBike';
import { getCapraStance } from './capraKinematics';
import { HORST_DIM, HorstSlot, setChainMatrix } from './HorstBike';
import { RiderFigure, type RiderFigureHandle } from './RiderFigure';
import { FOX38_DIM, RIG_PALETTE, type ProceduralRigHandle } from './rigTypes';

export interface FullBikeRigHandle {
  applyPose(frame: PlaybackFrameView): void;
  /** The flat ground datum, hidden while the terrain floor stands in for it. */
  setGroundVisible(visible: boolean): void;
  /** The whole assembly (every bike model and the rider), which the floor rolls onto a berm. */
  getRoot(): THREE.Group | null;
}

export interface FullBikeEnduroRigProps {
  readonly wheelSetup: WheelSetupId;
  readonly platformId: SuspensionPlatformId;
  readonly damperVariantId: DamperVariantId;
  readonly volumeTokens: number;
  readonly coilRate_lbIn: number;
  readonly coilPreloadTurns: number;
  readonly hboPosition: number;
  readonly lscClicksOut: number;
  readonly hscClicksOut: number;
  readonly lsrClicksOut: number;
  readonly hsrClicksOut: number;
  /** Stored setup of the unselected end (the fitted shock behind a fork); model defaults when omitted. */
  readonly passiveTuning?: SuspensionTuningParams;
  readonly cutaway?: boolean;
}

const MM_TO_M = 0.001;
const TYRE_TUBE_RADIUS_M = 0.032; // ~2.5" Enduro tyre carcass
const RIM_DEPTH_M = 0.022;
const STAY_HALF_WIDTH_M = 0.072; // Rear triangle lateral clearance around tyre/hub
const ROCKER_HALF_WIDTH_M = 0.03;
const HEAD_TUBE_LEN_M = 0.125;
/** Saddle height along the seat tube from the bottom bracket: dropped for descending. */
export const SADDLE_ALONG_M = 0.58;

interface TubeProps {
  readonly start: readonly [number, number, number];
  readonly end: readonly [number, number, number];
  readonly radius: number;
  readonly material: THREE.Material;
  readonly radialSegments?: number;
}

function FrameTube({ start, end, radius, material, radialSegments = 16 }: TubeProps) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(start[0], start[1], start[2]);
    const b = new THREE.Vector3(end[0], end[1], end[2]);
    const dir = b.clone().sub(a);
    const len = Math.max(0.001, dir.length());
    const mid = a.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    );
    return {
      position: [mid.x, mid.y, mid.z] as const,
      quaternion: q,
      length: len,
    };
  }, [start[0], start[1], start[2], end[0], end[1], end[2]]);

  return (
    <mesh position={position} quaternion={quaternion} material={material}>
      <cylinderGeometry args={[radius, radius, length, radialSegments]} />
    </mesh>
  );
}

interface WheelMeshProps {
  readonly outerRadius_m: number;
  readonly tyreMat: THREE.Material;
  readonly rimMat: THREE.Material;
  readonly spokeMat: THREE.Material;
  readonly hubMat: THREE.Material;
  readonly rotorMat: THREE.Material;
  readonly name: string;
}

function ProceduralWheel({
  outerRadius_m,
  tyreMat,
  rimMat,
  spokeMat,
  hubMat,
  rotorMat,
  name,
}: WheelMeshProps) {
  const torusMajor = Math.max(0.1, outerRadius_m - TYRE_TUBE_RADIUS_M);
  const rimRadius = Math.max(0.08, torusMajor - RIM_DEPTH_M);
  const spokeAngles = useMemo(() => {
    const count = 12;
    const arr: number[] = [];
    for (let i = 0; i < count; i += 1) {
      arr.push((i / count) * Math.PI);
    }
    return arr;
  }, []);

  const geometries = useMemo(() => {
    const tyre = new THREE.TorusGeometry(torusMajor, TYRE_TUBE_RADIUS_M, 16, 48);
    const rim = new THREE.TorusGeometry(rimRadius, 0.011, 10, 48);
    const hub = new THREE.CylinderGeometry(0.022, 0.022, 0.11, 20);
    const rotor = new THREE.CylinderGeometry(0.1, 0.1, 0.0025, 28);
    const spoke = new THREE.CylinderGeometry(0.0014, 0.0014, rimRadius * 2, 6);
    return { tyre, rim, hub, rotor, spoke };
  }, [torusMajor, rimRadius]);

  useEffect(() => {
    return () => {
      for (const geo of Object.values(geometries)) {
        geo.dispose();
      }
    };
  }, [geometries]);

  return (
    <group name={name}>
      <mesh geometry={geometries.tyre} material={tyreMat} />
      <mesh geometry={geometries.rim} material={rimMat} />
      <mesh geometry={geometries.hub} material={hubMat} rotation={[Math.PI * 0.5, 0, 0]} />
      <mesh
        geometry={geometries.rotor}
        material={rotorMat}
        position={[0, 0, -0.055]}
        rotation={[Math.PI * 0.5, 0, 0]}
      />
      {spokeAngles.map((angle, idx) => (
        <mesh
          key={idx}
          geometry={geometries.spoke}
          material={spokeMat}
          rotation={[0, 0, angle]}
        />
      ))}
    </group>
  );
}

export const FullBikeEnduroRig = forwardRef<FullBikeRigHandle, FullBikeEnduroRigProps>(
  function FullBikeEnduroRig(
    {
      wheelSetup,
      platformId,
      damperVariantId,
      volumeTokens,
      coilRate_lbIn,
      coilPreloadTurns,
      hboPosition,
      lscClicksOut,
      hscClicksOut,
      lsrClicksOut,
      hsrClicksOut,
      passiveTuning,
      cutaway = false,
    },
    ref,
  ) {
    const sceneRootRef = useRef<THREE.Group | null>(null);
    const bikeRootRef = useRef<THREE.Group | null>(null);
    const groundRef = useRef<THREE.Group | null>(null);
    const riderRef = useRef<RiderFigureHandle | null>(null);
    const chainstayGroupRef = useRef<THREE.Group | null>(null);
    const seatstayGroupRef = useRef<THREE.Group | null>(null);
    const rockerGroupRef = useRef<THREE.Group | null>(null);
    const rearShockMountRef = useRef<THREE.Group | null>(null);
    const rearWheelGroupRef = useRef<THREE.Group | null>(null);
    const frontWheelGroupRef = useRef<THREE.Group | null>(null);

    const proceduralBikeRef = useRef<THREE.Group | null>(null);
    const capraRef = useRef<CapraBikeHandle | null>(null);
    const capraModel = useSimConfigStore((s) => s.capraModel);
    const horstModel = useSimConfigStore((s) => s.horstModel);
    const horstChainRef = useRef<THREE.Group | null>(null);
    const horstHoseRef = useRef<THREE.Group | null>(null);

    const forkRef = useRef<ProceduralRigHandle | null>(null);
    const rearShockRef = useRef<ProceduralRigHandle | null>(null);

    const geom = useMemo(() => getFrameGeometry(wheelSetup), [wheelSetup]);
    const lut = useMemo(() => getHorstLinkLut(wheelSetup), [wheelSetup]);
    const capraStance = useMemo(() => getCapraStance(wheelSetup), [wheelSetup]);

    // Derived static coordinates in SI metres relative to BB = (0, 0, 0)
    const studioLook = useSimConfigStore(selectStudioLook);
    const layout = useMemo(() => {
      const yBb0 = geom.bbHeight_mm * MM_TO_M;
      const cosHta = Math.cos(geom.hta_rad);
      const sinHta = Math.sin(geom.hta_rad);
      const forkRotZ = Math.PI * 0.5 - geom.hta_rad;

      const pMain: [number, number, number] = [geom.pMain.x * MM_TO_M, geom.pMain.y * MM_TO_M, 0];
      const pRf: [number, number, number] = [
        geom.pRockerFrame.x * MM_TO_M,
        geom.pRockerFrame.y * MM_TO_M,
        0,
      ];
      const pSl: [number, number, number] = [
        geom.pShockLower.x * MM_TO_M,
        geom.pShockLower.y * MM_TO_M,
        0,
      ];
      const pHorst0: [number, number, number] = [
        geom.pHorst0.x * MM_TO_M,
        geom.pHorst0.y * MM_TO_M,
        0,
      ];
      const pRss0: [number, number, number] = [
        geom.pRockerSeatstay0.x * MM_TO_M,
        geom.pRockerSeatstay0.y * MM_TO_M,
        0,
      ];
      const pSu0: [number, number, number] = [
        geom.pShockUpper0.x * MM_TO_M,
        geom.pShockUpper0.y * MM_TO_M,
        0,
      ];
      const pAxle0: [number, number, number] = [
        geom.pAxle0.x * MM_TO_M,
        geom.pAxle0.y * MM_TO_M,
        0,
      ];

      // Exact front wheel axle at s = 0 (flush on Y = 0)
      const frontAxle0X = horstModel
        ? HORST_DIM.frontAxleX_m
        : (geom.pAxle0.x + geom.wheelbase_mm) * MM_TO_M;
      const frontAxle0Y = (geom.frontWheelRadius_mm - geom.bbHeight_mm) * MM_TO_M;

      // Exact fork crown position so Fox38ProceduralRig axle lands on frontAxle0
      const dxFork = FOX38_DIM.axleOffset_m * sinHta + FOX38_DIM.axleToCrown0_m * cosHta;
      const dyFork = FOX38_DIM.axleOffset_m * cosHta - FOX38_DIM.axleToCrown0_m * sinHta;
      const crown: [number, number, number] = [frontAxle0X - dxFork, frontAxle0Y - dyFork, 0];

      // Steerer / head tube upward unit direction: (-cosHta, +sinHta)
      const htLower: [number, number, number] = [
        crown[0] - 0.015 * cosHta,
        crown[1] + 0.015 * sinHta,
        0,
      ];
      const htUpper: [number, number, number] = [
        htLower[0] - HEAD_TUBE_LEN_M * cosHta,
        htLower[1] + HEAD_TUBE_LEN_M * sinHta,
        0,
      ];
      const stemBase: [number, number, number] = [
        htUpper[0] - 0.025 * cosHta,
        htUpper[1] + 0.025 * sinHta,
        0,
      ];
      const barCenter: readonly [number, number, number] = horstModel
        ? HORST_DIM.gripCentre
        : [stemBase[0] + 0.045, stemBase[1] + 0.02, 0];

      // Seat tube line through BB -> pRockerFrame -> seat collar
      const stLen = Math.hypot(pRf[0], pRf[1]);
      const stUx = pRf[0] / stLen;
      const stUy = pRf[1] / stLen;
      const seatCollar: [number, number, number] = [stUx * 0.44, stUy * 0.44, 0];
      const saddlePos: [number, number, number] = [stUx * SADDLE_ALONG_M, stUy * SADDLE_ALONG_M, 0];

      // Rocker local offsets from pRockerFrame
      const rockerToRss: [number, number, number] = [pRss0[0] - pRf[0], pRss0[1] - pRf[1], 0];
      const rockerToSu: [number, number, number] = [pSu0[0] - pRf[0], pSu0[1] - pRf[1], 0];

      return {
        yBb0,
        cosHta,
        sinHta,
        forkRotZ,
        pMain,
        pRf,
        pSl,
        pHorst0,
        pRss0,
        pSu0,
        pAxle0,
        frontAxle0X,
        frontAxle0Y,
        crown,
        htLower,
        htUpper,
        stemBase,
        barCenter,
        seatCollar,
        saddlePos,
        rockerToRss,
        rockerToSu,
        lCs_m: geom.derived.lCs_mm * MM_TO_M,
        lSs_m: geom.derived.lSs_mm * MM_TO_M,
        axU_m: geom.derived.axU_mm * MM_TO_M,
        axN_m: geom.derived.axN_mm * MM_TO_M,
        frontWheelRadius_m: geom.frontWheelRadius_mm * MM_TO_M,
        rearWheelRadius_m: geom.rearWheelRadius_mm * MM_TO_M,
      };
    }, [geom, horstModel]);

    const materials = useMemo(() => {
      const frame = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.frameMatte,
        metalness: 0.42,
        roughness: 0.38,
      });
      const frameAccent = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.frameAccent,
        metalness: 0.5,
        roughness: 0.3,
      });
      const linkage = new THREE.MeshStandardMaterial({
        color: '#3c4552',
        metalness: 0.65,
        roughness: 0.28,
      });
      const anodizedBlack = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.anodizedBlack,
        metalness: 0.65,
        roughness: 0.32,
      });
      const cncSilver = new THREE.MeshStandardMaterial({
        color: RIG_PALETTE.cncSilver,
        metalness: 0.85,
        roughness: 0.22,
      });
      const tyre = new THREE.MeshStandardMaterial({
        color: '#15181c',
        metalness: 0.04,
        roughness: 0.9,
      });
      const rim = new THREE.MeshStandardMaterial({
        color: '#1c2128',
        metalness: 0.55,
        roughness: 0.35,
      });
      const spoke = new THREE.MeshStandardMaterial({
        color: '#5c6673',
        metalness: 0.78,
        roughness: 0.3,
      });
      const rotor = new THREE.MeshStandardMaterial({
        color: '#9aa4b2',
        metalness: 0.9,
        roughness: 0.2,
      });
      const floor = new THREE.MeshStandardMaterial({
        color: '#0e141c',
        metalness: 0.1,
        roughness: 0.88,
      });
      // Lambert ignores the studio reflections that come with the CAD models
      const studioFloor = new THREE.MeshLambertMaterial({ color: '#0e141c' });

      return {
        frame,
        frameAccent,
        linkage,
        anodizedBlack,
        cncSilver,
        tyre,
        rim,
        spoke,
        rotor,
        floor,
        studioFloor,
      };
    }, []);

    useEffect(() => {
      return () => {
        for (const mat of Object.values(materials)) {
          mat.dispose();
        }
      };
    }, [materials]);

    // Imperative zero-GC pose application called inside R3F useFrame
    useImperativeHandle(
      ref,
      () => ({
        getRoot: () => sceneRootRef.current,
        setGroundVisible(visible: boolean) {
          if (groundRef.current) {
            groundRef.current.visible = visible;
          }
        },
        applyPose(frame: PlaybackFrameView) {
          const { bikePose } = frame;

          // Null until the Capra model is on screen
          const capra = capraRef.current;

          // The dyno clamps the frame and drives a wheel: nobody rides it
          riderRef.current?.applyPose(
            bikePose.riderHeave_m,
            bikePose.riderPitch_rad,
            frame.mode !== 'liveDyno',
            capra !== null,
          );

          // 1. Chassis heave & pitch: true elevation on a full-bike run, else relative to ground Y = 0
          if (bikeRootRef.current) {
            // The rider hangs from this group, so it stands where the bike on screen does
            bikeRootRef.current.position.y =
              (capra ? capraStance.bbHeight_mm * MM_TO_M : layout.yBb0) + bikePose.chassisHeave_m;
            bikeRootRef.current.rotation.z =
              (capra ? capraStance.pitch_rad : 0) + bikePose.chassisPitch_rad;
          }

          capra?.applyPose(bikePose, frame.travelMarks, frame.wheelAngles);

          // 2. Front fork & front wheel (locked onto fork axis at HTA = 63.9 deg)
          const frontStroke = bikePose.frontStroke_m;
          if (forkRef.current) {
            forkRef.current.applyState(
              frontStroke,
              bikePose.frontShaftVel_mps,
              bikePose.frontBottomOut,
              frame.travelMarks.front_m,
            );
          }
          if (frontWheelGroupRef.current) {
            frontWheelGroupRef.current.position.set(
              layout.frontAxle0X - frontStroke * layout.cosHta,
              layout.frontAxle0Y + frontStroke * layout.sinHta,
              0,
            );
            // +X is forward, +Y is up -> forward wheel rotation is clockwise about Z (-wheelAngles.front_rad)
            frontWheelGroupRef.current.rotation.z = -(frame.wheelAngles?.front_rad ?? 0);
          }

          // 3. Exact 4-bar Horst-link rear pivots
          const pivots =
            bikePose.rearPivots_mm ?? lut.evaluatePivotsAtRockerAngle(bikePose.rearRockerAngle_rad);

          const mainX = pivots.main.x * MM_TO_M;
          const mainY = pivots.main.y * MM_TO_M;
          const horstX = pivots.horst.x * MM_TO_M;
          const horstY = pivots.horst.y * MM_TO_M;
          const rssX = pivots.rockerSeatstay.x * MM_TO_M;
          const rssY = pivots.rockerSeatstay.y * MM_TO_M;
          const suX = pivots.shockUpper.x * MM_TO_M;
          const suY = pivots.shockUpper.y * MM_TO_M;
          const slX = pivots.shockLower.x * MM_TO_M;
          const slY = pivots.shockLower.y * MM_TO_M;
          const axleX = pivots.axle.x * MM_TO_M;
          const axleY = pivots.axle.y * MM_TO_M;

          if (chainstayGroupRef.current) {
            chainstayGroupRef.current.position.set(mainX, mainY, 0);
            chainstayGroupRef.current.rotation.z = Math.atan2(horstY - mainY, horstX - mainX);
          }

          if (seatstayGroupRef.current) {
            seatstayGroupRef.current.position.set(horstX, horstY, 0);
            seatstayGroupRef.current.rotation.z = Math.atan2(rssY - horstY, rssX - horstX);
          }

          if (rockerGroupRef.current) {
            rockerGroupRef.current.position.set(
              pivots.rockerFrame.x * MM_TO_M,
              pivots.rockerFrame.y * MM_TO_M,
              0,
            );
            rockerGroupRef.current.rotation.z = bikePose.rearRockerAngle_rad;
          }

          if (rearShockMountRef.current) {
            rearShockMountRef.current.position.set(suX, suY, 0);
            rearShockMountRef.current.rotation.z = Math.atan2(slX - suX, -(slY - suY));
          }

          if (rearShockRef.current) {
            rearShockRef.current.applyState(
              bikePose.rearStroke_m,
              bikePose.rearShaftVel_mps,
              bikePose.rearBottomOut,
              frame.travelMarks.rear_m,
            );
          }

          if (rearWheelGroupRef.current) {
            rearWheelGroupRef.current.position.set(axleX, axleY, 0);
            rearWheelGroupRef.current.rotation.z = -(frame.wheelAngles?.rear_rad ?? 0);
          }
          if (horstChainRef.current) {
            horstChainRef.current.matrixAutoUpdate = false;
            setChainMatrix(horstChainRef.current.matrix, axleX, axleY);
            horstChainRef.current.matrixWorldNeedsUpdate = true;
          }
          if (horstHoseRef.current) {
            horstHoseRef.current.scale.y = 1 - frontStroke / HORST_DIM.hoseLength_m;
          }
        },
      }),
      [layout, lut, capraStance],
    );

    const isForkSelected = platformId === 'fox38';
    const passive =
      passiveTuning ?? getDefaultTuningForPlatform(isForkSelected ? 'floatX2' : 'fox38');
    const activeDials = {
      damperVariantId,
      platformId,
      volumeTokens,
      coilRate_lbIn,
      coilPreloadTurns,
      hboPosition,
      lscClicksOut,
      hscClicksOut,
      lsrClicksOut,
      hsrClicksOut,
    };
    const forkSetup = isForkSelected ? activeDials : passive;
    const shockSetup = isForkSelected ? passive : activeDials;
    const showRearCutaway = cutaway && platformId === 'floatX2';
    const showForkCutaway = cutaway && isForkSelected;

    // Initial shock orientation at s = 0
    const initShockRotZ = Math.atan2(
      layout.pSl[0] - layout.pSu0[0],
      -(layout.pSl[1] - layout.pSu0[1]),
    );

    return (
      <group ref={sceneRootRef} name="enduro-scene-root">
        {/* Ground Datum Plane (Y = 0) */}
        <group ref={groundRef} name="ground-datum">
          <mesh
            position={[0.18, 0, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            material={studioLook ? materials.studioFloor : materials.floor}
            name="ground-datum-plane"
          >
            <planeGeometry args={[12, 8]} />
          </mesh>
          <gridHelper args={[10, 40, '#2a394a', '#17212c']} position={[0.18, 0.001, 0]} />
        </group>

        {/* Articulated Bike Root (heave/pitch driven in applyPose) */}
        <group
          ref={bikeRootRef}
          position={[0, layout.yBb0, 0]}
          userData={{ restY_m: layout.yBb0 }}
          name="bike-root"
        >
          <RiderFigure
            ref={riderRef}
            barCenter={layout.barCenter}
            // Weight moves this centre by under 1 cm, so the figure uses the 75 kg one
            riderX_m={FRAME_CG_X_M + computeRiderFrameLever_m(75, wheelSetup)}
          />

          {/* Everything but the rider, hidden while the Capra model stands in for it */}
          <group ref={proceduralBikeRef} name="procedural-bike">
            {/* Front Triangle */}
            <group name="front-triangle">
              <HorstSlot enabled={horstModel} part="frame">
                {/* Down Tube */}
                <FrameTube
                  start={[0.0, 0.0, 0]}
                  end={layout.htLower}
                  radius={0.028}
                  material={materials.frame}
                />
                {/* Top Tube */}
                <FrameTube
                  start={[layout.seatCollar[0] * 0.88, layout.seatCollar[1] * 0.88, 0]}
                  end={layout.htUpper}
                  radius={0.021}
                  material={materials.frame}
                />
                {/* Seat Tube */}
                <FrameTube
                  start={[0, 0, 0]}
                  end={layout.seatCollar}
                  radius={0.02}
                  material={materials.frame}
                />
                {/* Head Tube */}
                <FrameTube
                  start={layout.htLower}
                  end={layout.htUpper}
                  radius={0.026}
                  material={materials.frame}
                />
                {/* Shock Lower Mount Gusset */}
                <FrameTube
                  start={[0, 0.015, 0]}
                  end={layout.pSl}
                  radius={0.016}
                  material={materials.frameAccent}
                />

                {/* BB Shell, Crankset & Chainring */}
                <mesh rotation={[Math.PI * 0.5, 0, 0]} material={materials.anodizedBlack}>
                  <cylinderGeometry args={[0.03, 0.03, 0.088, 20]} />
                </mesh>
                <mesh
                  position={[0, 0, 0.052]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  material={materials.cncSilver}
                >
                  <cylinderGeometry args={[0.068, 0.068, 0.005, 24]} />
                </mesh>
                <FrameTube
                  start={[0, 0, 0.062]}
                  end={[0.135, -0.105, 0.062]}
                  radius={0.01}
                  material={materials.anodizedBlack}
                />
                <FrameTube
                  start={[0, 0, -0.062]}
                  end={[-0.135, 0.105, -0.062]}
                  radius={0.01}
                  material={materials.anodizedBlack}
                />

                {/* Dropper Post & Saddle */}
                <FrameTube
                  start={layout.seatCollar}
                  end={layout.saddlePos}
                  radius={0.015}
                  material={materials.anodizedBlack}
                />
                <mesh position={layout.saddlePos} rotation={[0, 0, 0.06]} material={materials.tyre}>
                  <boxGeometry args={[0.25, 0.028, 0.13]} />
                </mesh>

                {/* Stem & Handlebars */}
                <FrameTube
                  start={layout.stemBase}
                  end={layout.barCenter}
                  radius={0.016}
                  material={materials.anodizedBlack}
                />
                <mesh
                  position={layout.barCenter}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  material={materials.anodizedBlack}
                >
                  <cylinderGeometry args={[0.013, 0.013, 0.78, 16]} />
                </mesh>

                {/* Fixed Frame Pivot Bolts */}
                {[layout.pMain, layout.pRf, layout.pSl].map((pt, i) => (
                  <mesh
                    key={i}
                    position={pt}
                    rotation={[Math.PI * 0.5, 0, 0]}
                    material={materials.cncSilver}
                  >
                    <cylinderGeometry args={[0.011, 0.011, 0.072, 16]} />
                  </mesh>
                ))}
              </HorstSlot>
            </group>

            {/* Front Fork (Fox 38 at exact 63.9 deg HTA) */}
            <group position={layout.crown} rotation={[0, 0, layout.forkRotZ]}>
              <Fox38HybridRig
                ref={forkRef}
                damperVariantId={forkSetup.damperVariantId === 'gripX2' ? 'gripX2' : 'grip2'}
                volumeTokens={forkSetup.volumeTokens}
                lscClicksOut={forkSetup.lscClicksOut}
                hscClicksOut={forkSetup.hscClicksOut}
                lsrClicksOut={forkSetup.lsrClicksOut}
                hsrClicksOut={forkSetup.hsrClicksOut}
                cutaway={showForkCutaway}
              />
            </group>

            {/* Front Wheel (switches visibly between 29" 372 mm and 27.5" 353 mm) */}
            <group
              ref={frontWheelGroupRef}
              position={[layout.frontAxle0X, layout.frontAxle0Y, 0]}
            >
              <HorstSlot
                enabled={horstModel}
                part="frontWheel"
                scale={layout.frontWheelRadius_m / HORST_DIM.tyreRadius_m}
              >
                <ProceduralWheel
                  outerRadius_m={layout.frontWheelRadius_m}
                  tyreMat={materials.tyre}
                  rimMat={materials.rim}
                  spokeMat={materials.spoke}
                  hubMat={materials.anodizedBlack}
                  rotorMat={materials.rotor}
                  name={wheelSetup === '27.5' ? 'front-wheel-27-5' : 'front-wheel-29'}
                />
              </HorstSlot>
            </group>

            {/* Rear 4-Bar Linkage: Chainstay */}
            <group
              ref={chainstayGroupRef}
              position={layout.pMain}
              rotation={[
                0,
                0,
                Math.atan2(
                  layout.pHorst0[1] - layout.pMain[1],
                  layout.pHorst0[0] - layout.pMain[0],
                ),
              ]}
              name="chainstay-link"
            >
              <HorstSlot enabled={horstModel} part="chainstay">
                <FrameTube
                  start={[0, 0, -STAY_HALF_WIDTH_M]}
                  end={[layout.lCs_m, 0, -STAY_HALF_WIDTH_M]}
                  radius={0.013}
                  material={materials.frame}
                />
                <FrameTube
                  start={[0, 0, STAY_HALF_WIDTH_M]}
                  end={[layout.lCs_m, 0, STAY_HALF_WIDTH_M]}
                  radius={0.013}
                  material={materials.frame}
                />
                <FrameTube
                  start={[0.02, 0, -STAY_HALF_WIDTH_M]}
                  end={[0.02, 0, STAY_HALF_WIDTH_M]}
                  radius={0.013}
                  material={materials.frame}
                />
                {/* Horst pivot cap */}
                <mesh
                  position={[layout.lCs_m, 0, 0]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  material={materials.cncSilver}
                >
                  <cylinderGeometry args={[0.009, 0.009, STAY_HALF_WIDTH_M * 2 + 0.016, 14]} />
                </mesh>
              </HorstSlot>
            </group>

            {/* Rear 4-Bar Linkage: Seatstay + Rigid Dropout Arm to Rear Axle */}
            <group
              ref={seatstayGroupRef}
              position={layout.pHorst0}
              rotation={[
                0,
                0,
                Math.atan2(
                  layout.pRss0[1] - layout.pHorst0[1],
                  layout.pRss0[0] - layout.pHorst0[0],
                ),
              ]}
              name="seatstay-link"
            >
              <HorstSlot
                enabled={horstModel}
                part={wheelSetup === '29er' ? 'seatstay29er' : 'seatstayMullet'}
              >
                <FrameTube
                  start={[0, 0, -STAY_HALF_WIDTH_M]}
                  end={[layout.lSs_m, 0, -ROCKER_HALF_WIDTH_M]}
                  radius={0.011}
                  material={materials.frame}
                />
                <FrameTube
                  start={[0, 0, STAY_HALF_WIDTH_M]}
                  end={[layout.lSs_m, 0, ROCKER_HALF_WIDTH_M]}
                  radius={0.011}
                  material={materials.frame}
                />
                {/* Rigid dropout extension from Horst pivot to rear axle */}
                <FrameTube
                  start={[0, 0, -STAY_HALF_WIDTH_M]}
                  end={[layout.axU_m, layout.axN_m, -STAY_HALF_WIDTH_M]}
                  radius={0.012}
                  material={materials.frameAccent}
                />
                <FrameTube
                  start={[0, 0, STAY_HALF_WIDTH_M]}
                  end={[layout.axU_m, layout.axN_m, STAY_HALF_WIDTH_M]}
                  radius={0.012}
                  material={materials.frameAccent}
                />
                {/* Rocker-seatstay pivot cap */}
                <mesh
                  position={[layout.lSs_m, 0, 0]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  material={materials.cncSilver}
                >
                  <cylinderGeometry args={[0.009, 0.009, ROCKER_HALF_WIDTH_M * 2 + 0.018, 14]} />
                </mesh>
              </HorstSlot>
            </group>

            {/* Rear 4-Bar Linkage: Rocker Link */}
            <group ref={rockerGroupRef} position={layout.pRf} name="rocker-link">
              <HorstSlot enabled={horstModel} part="rocker">
                {[-ROCKER_HALF_WIDTH_M, ROCKER_HALF_WIDTH_M].map((zOff, idx) => (
                  <group key={idx}>
                    <FrameTube
                      start={[0, 0, zOff]}
                      end={[layout.rockerToRss[0], layout.rockerToRss[1], zOff]}
                      radius={0.012}
                      material={materials.linkage}
                    />
                    <FrameTube
                      start={[0, 0, zOff]}
                      end={[layout.rockerToSu[0], layout.rockerToSu[1], zOff]}
                      radius={0.012}
                      material={materials.linkage}
                    />
                    <FrameTube
                      start={[layout.rockerToRss[0], layout.rockerToRss[1], zOff]}
                      end={[layout.rockerToSu[0], layout.rockerToSu[1], zOff]}
                      radius={0.01}
                      material={materials.linkage}
                    />
                  </group>
                ))}
                {/* Upper shock eyelet axle pin */}
                <mesh
                  position={layout.rockerToSu}
                  rotation={[Math.PI * 0.5, 0, 0]}
                  material={materials.cncSilver}
                >
                  <cylinderGeometry args={[0.0085, 0.0085, ROCKER_HALF_WIDTH_M * 2 + 0.014, 14]} />
                </mesh>
              </HorstSlot>
            </group>

            {/* Rear Shock (tracks shockUpper -> shockLower with zero detachment) */}
            <group
              ref={rearShockMountRef}
              position={layout.pSu0}
              rotation={[0, 0, initShockRotZ]}
              name="rear-shock-mount"
            >
              {shockSetup.platformId === 'superDeluxeCoil' ? (
                <SuperDeluxeCoilHybridRig
                  ref={rearShockRef}
                  coilRate_lbIn={shockSetup.coilRate_lbIn}
                  coilPreloadTurns={shockSetup.coilPreloadTurns}
                  hboPosition={shockSetup.hboPosition}
                  lscClicksOut={shockSetup.lscClicksOut}
                  hscClicksOut={shockSetup.hscClicksOut}
                  lsrClicksOut={shockSetup.lsrClicksOut}
                />
              ) : (
                <FloatX2HybridRig
                  ref={rearShockRef}
                  volumeTokens={shockSetup.volumeTokens}
                  lscClicksOut={shockSetup.lscClicksOut}
                  hscClicksOut={shockSetup.hscClicksOut}
                  lsrClicksOut={shockSetup.lsrClicksOut}
                  hsrClicksOut={shockSetup.hsrClicksOut}
                  cutaway={showRearCutaway}
                />
              )}
            </group>

            {/* Rear Wheel (switches visibly between 29" 372 mm and 27.5" 353 mm) */}
            <group ref={rearWheelGroupRef} position={layout.pAxle0}>
              <HorstSlot enabled={horstModel} part="rearWheel">
                <ProceduralWheel
                  outerRadius_m={layout.rearWheelRadius_m}
                  tyreMat={materials.tyre}
                  rimMat={materials.rim}
                  spokeMat={materials.spoke}
                  hubMat={materials.anodizedBlack}
                  rotorMat={materials.rotor}
                  name={wheelSetup === '29er' ? 'rear-wheel-29' : 'rear-wheel-27-5'}
                />
              </HorstSlot>
              <HorstSlot
                enabled={horstModel}
                part="rearTyre"
                scale={layout.rearWheelRadius_m / HORST_DIM.tyreRadius_m}
              />
            </group>
            <HorstSlot enabled={horstModel} part="chain" groupRef={horstChainRef} />
            <HorstSlot
              enabled={horstModel}
              part="brakeHose"
              groupRef={horstHoseRef}
              position={HORST_DIM.hoseTop}
              rotationZ={layout.forkRotZ}
            />
          </group>
        </group>

        {capraModel ? (
          <CapraBike
            ref={capraRef}
            replaces={proceduralBikeRef}
            wheelSetup={wheelSetup}
            forkSetup={forkSetup}
            shockSetup={shockSetup}
            forkCutaway={showForkCutaway}
            shockCutaway={showRearCutaway}
          />
        ) : null}
      </group>
    );
  },
);
