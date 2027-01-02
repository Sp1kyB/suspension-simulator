/**
 * Unified Mechanical Kinematics & Virtual-Work Transmission Adapters (M2-02)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.2, §2.7, §3.3
 *
 * Implements FrameKinematicsPort across all three mechanical rig contexts:
 *  1. 1:1 Direct Bench (MR = 1.0)
 *  2. In-Frame Fork (HTA = 63.9°, MR = sin(HTA), virtual-work projection & bushing normal load)
 *  3. In-Frame Rear 4-Bar Horst-Link (512-node Cubic-Hermite LUT parameterized by WheelSetupId)
 */

import type {
  FrameKinematicsPort,
  KinematicsEvalResult,
  MechanicalRigMode,
  SuspensionEnd,
  SuspensionPlatformId,
  WheelSetupId,
} from '../../types/contracts';
import { getFrameGeometry } from '../constants/frameGeometry';
import { M_PER_MM, SUSPENSION_MODELS } from '../constants/oemSpecs';
import {
  type HorstLinkHermiteLut,
  createHorstLinkLutSample,
  getHorstLinkLut,
} from './horstLinkSolver';

const MM_PER_M = 1e3;

/**
 * Axle to lower (near) bushing along the fork axis [m]. Both bushings sit in the lower casting, which
 * moves with the axle on a right-side-up fork, so this does not change with stroke (#160).
 * [CALIBRATED ESTIMATE]
 */
export const FORK_BUSHING_OVERHANG_M = 0.24;
/** Spacing between the two bushings in the lower casting [m] [CALIBRATED ESTIMATE] */
export const FORK_BUSHING_SPACING_M = 0.14;

/** Caller-owned scalar kinematics state for allocation-free RK4 stages (no pivots). */
export type KinematicsScratch = {
  -readonly [K in keyof Omit<KinematicsEvalResult, 'pivots2D_mm'>]: KinematicsEvalResult[K];
};

export function createKinematicsScratch(): KinematicsScratch {
  return { stroke_m: 0, shaftVel_mps: 0, motionRatio: 1, rockerAngle_rad: 0 };
}

export interface KinematicsAdapter extends FrameKinematicsPort {
  readonly end: SuspensionEnd;
  readonly rigMode: MechanicalRigMode;
  readonly wheelSetup: WheelSetupId;
  /**
   * Extra inertia of wheel motion relative to the frame, as a share of the unsprung mass [-]. A fork
   * carries its wheel back as it carries it up, so against a fixed frame the wheel moves as
   * m_u * (1 + cot^2(HTA)) = m_u / sin^2(HTA) (F-07). 0 where the wheel moves straight up.
   */
  readonly relativeInertiaFactor: number;
  /**
   * Map vertical wheel-to-chassis compression [m] and compression rate [m/s] -> 1D shaft state.
   * For 4-bar rear linkage, `includePivots` (default `true`) attaches exact closed-loop 2D pivots [mm].
   */
  solveFromWheelCompression(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    includePivots?: boolean,
  ): KinematicsEvalResult;
  /** Allocation-free scalar `solveFromWheelCompression` writing into caller-owned `out`. */
  solveFromWheelCompressionInto(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    out: KinematicsScratch,
  ): void;
  /** Map 1D shaft stroke [m] -> vertical wheel-to-chassis compression deltaZw [m]. */
  solveWheelTravelFromStroke(stroke_m: number): number;
  /** Map 1D shaft stroke [m] and shaft speed [m/s] -> full kinematics state. */
  solveFromStroke(
    stroke_m: number,
    shaftVel_mps?: number,
    includePivots?: boolean,
  ): KinematicsEvalResult;
  /**
   * Virtual-work force projection from 1D axial shaft force [N] to vertical wheel-rate force [N]:
   * F_w,susp = F_shaft / MR(s) so F_w,susp * d(deltaZw) === F_shaft * ds.
   */
  projectShaftForceToWheel(shaftForce_N: number, motionRatio: number): number;
  /**
   * Virtual-work equilibrium mapping from vertical wheel load [N] to required 1D axial shaft force [N]:
   * F_shaft = F_w,susp * MR(s).
   */
  projectWheelForceToShaft(wheelForce_N: number, motionRatio: number): number;
  /**
   * Summed normal reaction N_bush [N] of both stanchion bushings at stroke s, from the vertical tyre
   * load [N] and the horizontal ground force at the contact patch (+ forward) [N]. `axleForce_N` is a
   * horizontal force through the axle (+ forward), and `pitch_rad` steepens the fork as the nose drops.
   * Non-zero only for In-Frame Fork (§2.6C).
   */
  computeBushingNormalLoad(
    tyreForce_N: number,
    stroke_m: number,
    groundForce_N?: number,
    axleForce_N?: number,
    pitch_rad?: number,
  ): number;
}

const DEG_TO_RAD = Math.PI / 180;
/**
 * Pitch up to which the fork leans exactly with the frame [rad], and the band over which the lean then
 * eases to a stop [CALIBRATED ESTIMATE]. At 64 deg nose-up the fork lies flat and a vertical wheel
 * coordinate no longer says how far it is compressed. Both limits lie outside every pitch reached with
 * the wheels loaded: 22 deg nose-up and 36 deg nose-down over all courses, 45-120 kg and 7.5-15 m/s.
 */
export const FORK_LEAN_EXACT_NOSE_UP_RAD = 25 * DEG_TO_RAD;
export const FORK_LEAN_EXACT_NOSE_DOWN_RAD = 45 * DEG_TO_RAD;
export const FORK_LEAN_EASE_RAD = 10 * DEG_TO_RAD;

/** Lean of the fork with the frame [rad] at a pitch (+ nose-up). Equal to the pitch while riding. */
export function computeForkLean_rad(pitch_rad: number): number {
  const limit_rad = pitch_rad > 0 ? FORK_LEAN_EXACT_NOSE_UP_RAD : -FORK_LEAN_EXACT_NOSE_DOWN_RAD;
  const over_rad = pitch_rad - limit_rad;
  return over_rad * limit_rad <= 0
    ? pitch_rad
    : limit_rad + FORK_LEAN_EASE_RAD * Math.tanh(over_rad / FORK_LEAN_EASE_RAD);
}

/** Change of that lean per unit of pitch [-], from the lean itself. */
function computeForkLeanRate(lean_rad: number): number {
  const limit_rad = lean_rad > 0 ? FORK_LEAN_EXACT_NOSE_UP_RAD : FORK_LEAN_EXACT_NOSE_DOWN_RAD;
  const eased = Math.max(0, (Math.abs(lean_rad) - limit_rad) / FORK_LEAN_EASE_RAD);
  return 1 - eased * eased;
}

export interface PitchedForkScratch extends KinematicsScratch {
  /** Change of the frame's lever to the front axle from static sag [m] (- as the fork dives) */
  leverShift_m: number;
  /** Forward travel of the front axle per metre of vertical wheel compression [-] */
  axleSlope: number;
}

export function createPitchedForkScratch(): PitchedForkScratch {
  return { ...createKinematicsScratch(), leverShift_m: 0, axleSlope: 0 };
}

export interface ForkKinematicsAdapter extends KinematicsAdapter {
  readonly hta_rad: number;
  readonly sinHta: number;
  readonly cosHta: number;
  /** Forward horizontal front-axle roll deltaX_u = s * cos(HTA) [m] (§2.2). */
  solveAxleForwardRollFromStroke(stroke_m: number): number;
  /**
   * Fork state with the frame pitched by `pitch_rad` (+ nose-up) from static sag (F-08). The fork leans
   * at H = hta - lean, and sliding it carries the axle back by s * cos(H). `deltaZw_m` is the vertical
   * compression measured with the front lever of static sag, where the fork's setback is
   * `sagSetback_m`, so
   *   s * sin(H) + sagSetback * lean = deltaZw.
   * `lean` is the pitch, see `computeForkLean_rad`.
   * `leverShift_m` and `axleSlope` are derivatives of that one constraint, so the forces built on them
   * do no net work of their own.
   */
  solvePitchedInto(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    pitch_rad: number,
    pitchRate_radps: number,
    sagSetback_m: number,
    out: PitchedForkScratch,
  ): void;
}

export function isForkKinematicsAdapter(
  adapter: KinematicsAdapter,
): adapter is ForkKinematicsAdapter {
  return adapter.end === 'front' && adapter.rigMode === 'inFrame';
}

export interface RearHorstLinkKinematicsAdapter extends KinematicsAdapter {
  readonly lut: HorstLinkHermiteLut;
}

/**
 * 1:1 Direct Bench kinematics adapter:
 * deltaZw = s, MR(s) === 1.0, v_s = deltaZwVel, N_bush === 0.
 */
export function createDirectBenchKinematicsAdapter(
  end: SuspensionEnd = 'front',
  wheelSetup: WheelSetupId = '29er',
): KinematicsAdapter {
  function solveFromWheelCompressionInto(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    out: KinematicsScratch,
  ): void {
    out.stroke_m = deltaZw_m;
    out.shaftVel_mps = deltaZwVel_mps;
    out.motionRatio = 1.0;
    out.rockerAngle_rad = 0.0;
  }

  return {
    end,
    rigMode: 'directBench',
    wheelSetup,
    relativeInertiaFactor: 0,
    solveFromWheelCompression(deltaZw_m: number, deltaZwVel_mps: number): KinematicsEvalResult {
      const out = createKinematicsScratch();
      solveFromWheelCompressionInto(deltaZw_m, deltaZwVel_mps, out);
      return out;
    },
    solveFromWheelCompressionInto,
    solveWheelTravelFromStroke(stroke_m: number): number {
      return stroke_m;
    },
    solveFromStroke(stroke_m: number, shaftVel_mps = 0): KinematicsEvalResult {
      return {
        stroke_m,
        shaftVel_mps,
        motionRatio: 1.0,
        rockerAngle_rad: 0.0,
      };
    },
    projectShaftForceToWheel(shaftForce_N: number, _motionRatio = 1.0): number {
      return shaftForce_N;
    },
    projectWheelForceToShaft(wheelForce_N: number, _motionRatio = 1.0): number {
      return wheelForce_N;
    },
    computeBushingNormalLoad(_tyreForce_N: number, _stroke_m: number): number {
      return 0.0;
    },
  };
}

/**
 * 63.9° In-Frame Fork virtual-work projection adapter (§2.2):
 *  - MR_fork === sin(HTA) = 0.89802758...
 *  - s = deltaZw / sin(HTA), v_s = deltaZwVel / sin(HTA)
 *  - F_w,susp = F_shaft / sin(HTA)
 *  - N_bush: cantilever reaction on two bushings, see computeBushingNormalLoad
 */
export function createForkKinematicsAdapter(
  wheelSetup: WheelSetupId = '29er',
  htaOverride_rad?: number,
): ForkKinematicsAdapter {
  const geom = getFrameGeometry(wheelSetup);
  const hta_rad = htaOverride_rad ?? geom.hta_rad;
  const sinHta = Math.sin(hta_rad);
  const cosHta = Math.cos(hta_rad);
  const invSinHta = 1 / sinHta;
  const wheelRadius_m = geom.frontWheelRadius_mm * M_PER_MM;

  function solveFromWheelCompressionInto(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    out: KinematicsScratch,
  ): void {
    out.stroke_m = deltaZw_m * invSinHta;
    out.shaftVel_mps = deltaZwVel_mps * invSinHta;
    out.motionRatio = sinHta;
    out.rockerAngle_rad = 0.0;
  }

  return {
    end: 'front',
    rigMode: 'inFrame',
    wheelSetup,
    relativeInertiaFactor: (cosHta * cosHta) / (sinHta * sinHta),
    hta_rad,
    sinHta,
    cosHta,
    solveFromWheelCompression(deltaZw_m: number, deltaZwVel_mps: number): KinematicsEvalResult {
      const out = createKinematicsScratch();
      solveFromWheelCompressionInto(deltaZw_m, deltaZwVel_mps, out);
      return out;
    },
    solveFromWheelCompressionInto,
    solveWheelTravelFromStroke(stroke_m: number): number {
      return stroke_m * sinHta;
    },
    solveFromStroke(stroke_m: number, shaftVel_mps = 0): KinematicsEvalResult {
      return {
        stroke_m,
        shaftVel_mps,
        motionRatio: sinHta,
        rockerAngle_rad: 0.0,
      };
    },
    solveAxleForwardRollFromStroke(stroke_m: number): number {
      return stroke_m * cosHta;
    },
    projectShaftForceToWheel(shaftForce_N: number, motionRatio = sinHta): number {
      return shaftForce_N / motionRatio;
    },
    projectWheelForceToShaft(wheelForce_N: number, motionRatio = sinHta): number {
      return wheelForce_N * motionRatio;
    },
    solvePitchedInto(
      deltaZw_m: number,
      deltaZwVel_mps: number,
      pitch_rad: number,
      pitchRate_radps: number,
      sagSetback_m: number,
      out: PitchedForkScratch,
    ): void {
      const lean_rad = computeForkLean_rad(pitch_rad);
      const angle_rad = hta_rad - lean_rad;
      const sin = Math.sin(angle_rad);
      const cos = Math.cos(angle_rad);
      const stroke_m = (deltaZw_m - sagSetback_m * lean_rad) / sin;
      const leverShift_m = computeForkLeanRate(lean_rad) * (sagSetback_m - stroke_m * cos);
      out.stroke_m = stroke_m;
      out.shaftVel_mps = (deltaZwVel_mps - leverShift_m * pitchRate_radps) / sin;
      out.motionRatio = sin;
      out.rockerAngle_rad = 0.0;
      out.leverShift_m = leverShift_m;
      out.axleSlope = -cos / sin;
    },
    computeBushingNormalLoad(
      tyreForce_N: number,
      _stroke_m: number,
      groundForce_N = 0,
      axleForce_N = 0,
      pitch_rad = 0,
    ): number {
      const angle_rad = hta_rad - computeForkLean_rad(pitch_rad);
      const sin = Math.sin(angle_rad);
      const cos = Math.cos(angle_rad);
      // Load across the fork axis at the axle, and its moment about the lower bushing. The patch is
      // one wheel radius below the axle, so a ground force adds the couple X * R_w. A bump's push
      // points at the axle and adds none.
      const across_N = tyreForce_N * cos + (groundForce_N + axleForce_N) * sin;
      const upper_N =
        (across_N * FORK_BUSHING_OVERHANG_M + groundForce_N * wheelRadius_m) / FORK_BUSHING_SPACING_M;
      return Math.abs(upper_N) + Math.abs(across_N + upper_N);
    },
  };
}

/**
 * Closed-Loop 4-Bar Horst-Link In-Frame Rear adapter (§2.2, §2.7):
 *  - Parameterized by WheelSetupId ('29er' | 'mullet') via 512-node Cubic-Hermite LUT
 *  - MR_rear(s) = LR(s) = d(deltaZw)/ds
 *  - s = Phi_link(deltaZw), v_s = deltaZwVel / LR(s)
 *  - F_w,susp = F_shaft / LR(s)
 */
export function createRearHorstLinkKinematicsAdapter(
  wheelSetup: WheelSetupId = '29er',
): RearHorstLinkKinematicsAdapter {
  const lut = getHorstLinkLut(wheelSetup);
  const lutScratch = createHorstLinkLutSample();

  function solveFromWheelCompressionInto(
    deltaZw_m: number,
    deltaZwVel_mps: number,
    out: KinematicsScratch,
  ): void {
    lut.evaluateFromWheelTravelInto(deltaZw_m * MM_PER_M, lutScratch);
    out.stroke_m = lutScratch.stroke_mm * M_PER_MM;
    out.shaftVel_mps = deltaZwVel_mps / lutScratch.leverageRatio;
    out.motionRatio = lutScratch.leverageRatio;
    out.rockerAngle_rad = lutScratch.rockerAngle_rad;
  }

  return {
    end: 'rear',
    rigMode: 'inFrame',
    wheelSetup,
    relativeInertiaFactor: 0,
    lut,
    solveFromWheelCompression(
      deltaZw_m: number,
      deltaZwVel_mps: number,
      includePivots = true,
    ): KinematicsEvalResult {
      const out = createKinematicsScratch();
      solveFromWheelCompressionInto(deltaZw_m, deltaZwVel_mps, out);
      if (!includePivots) {
        return out;
      }
      return { ...out, pivots2D_mm: lut.evaluatePivotsAtRockerAngle(out.rockerAngle_rad) };
    },
    solveFromWheelCompressionInto,
    solveWheelTravelFromStroke(stroke_m: number): number {
      return lut.solveWheelTravelFromStrokeMm(stroke_m * MM_PER_M) * M_PER_MM;
    },
    solveFromStroke(
      stroke_m: number,
      shaftVel_mps = 0,
      includePivots = true,
    ): KinematicsEvalResult {
      const sample = lut.evaluateFromStrokeMm(stroke_m * MM_PER_M);
      if (!includePivots) {
        return {
          stroke_m,
          shaftVel_mps,
          motionRatio: sample.leverageRatio,
          rockerAngle_rad: sample.rockerAngle_rad,
        };
      }
      return {
        stroke_m,
        shaftVel_mps,
        motionRatio: sample.leverageRatio,
        rockerAngle_rad: sample.rockerAngle_rad,
        pivots2D_mm: lut.evaluatePivotsAtRockerAngle(sample.rockerAngle_rad),
      };
    },
    projectShaftForceToWheel(shaftForce_N: number, motionRatio: number): number {
      return shaftForce_N / motionRatio;
    },
    projectWheelForceToShaft(wheelForce_N: number, motionRatio: number): number {
      return wheelForce_N * motionRatio;
    },
    computeBushingNormalLoad(_tyreForce_N: number, _stroke_m: number): number {
      return 0.0;
    },
  };
}

export interface CreateKinematicsAdapterOptions {
  readonly end: SuspensionEnd;
  readonly rigMode: MechanicalRigMode;
  readonly wheelSetup?: WheelSetupId;
}

/** Factory selecting 1:1 Direct Bench, 63.9° Fork, or 4-Bar Rear Horst-Link adapter. */
export function createKinematicsAdapter(
  options: CreateKinematicsAdapterOptions,
): KinematicsAdapter {
  const wheelSetup = options.wheelSetup ?? '29er';
  if (options.rigMode === 'directBench') {
    return createDirectBenchKinematicsAdapter(options.end, wheelSetup);
  }
  return options.end === 'front'
    ? createForkKinematicsAdapter(wheelSetup)
    : createRearHorstLinkKinematicsAdapter(wheelSetup);
}

/** Convenience factory resolving SuspensionEnd from platformId ('fox38' | 'floatX2' | 'superDeluxeCoil'). */
export function createKinematicsAdapterForPlatform(
  platformId: SuspensionPlatformId,
  rigMode: MechanicalRigMode,
  wheelSetup: WheelSetupId = '29er',
): KinematicsAdapter {
  const model = SUSPENSION_MODELS[platformId];
  return createKinematicsAdapter({
    end: model.end,
    rigMode,
    wheelSetup,
  });
}
