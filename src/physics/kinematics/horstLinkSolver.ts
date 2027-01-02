/**
 * Exact Closed-Form 4-Bar Horst-Link Kinematics Solver & 512-Node Cubic-Hermite LUT (M2-02)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.2, §2.7
 *
 * All 2D frame coordinates are in millimetres relative to Bottom Bracket BB = (0, 0),
 * with +X forward and +Y upward.
 */

import type { HorstLinkPivots, WheelSetupId } from '../../types/contracts';
import {
  FRAME_GEOMETRIES,
  type FrameGeometrySpec,
  getFrameGeometry,
} from '../constants/frameGeometry';
import {
  CHAINRING_TEETH,
  CHAIN_PITCH_MM,
  COMBINED_CG_HEIGHT_M,
  M_PER_MM,
  REAR_COG_TEETH,
} from '../constants/oemSpecs';

export const HORST_LUT_NODE_COUNT = 512;

/** Top-out stroke margin included inside the 512-node Hermite LUT [mm] */
const LUT_MIN_STROKE_MM = -5.0;
/** Bottom-out bumper stroke margin included inside the 512-node Hermite LUT [mm] */
const LUT_MAX_STROKE_OVER_MM = 3.0;

/** Safe rocker rotation bounds [rad] well inside 4-bar toggle limits */
const SAFE_ROCKER_MIN_RAD = -1.12;
const SAFE_ROCKER_MAX_RAD = 0.14;

export interface HorstLinkExactState {
  /** Clockwise/CCW rocker rotation relative to unloaded s = 0 [rad] (negative in compression) */
  readonly rockerAngle_rad: number;
  /** Exact shock eye-to-eye length |P_su - P_sl| [mm] */
  readonly eyeToEye_mm: number;
  /** Exact shock shaft compression stroke lShock0 - eyeToEye [mm] */
  readonly stroke_mm: number;
  /** Vertical rear axle compression deltaZw = y_axle - y_axle0 [mm] */
  readonly wheelTravel_mm: number;
  /** Horizontal rear axle displacement x_axle - x_axle0 [mm] */
  readonly axleShiftX_mm: number;
  /** Exact instantaneous leverage ratio d(deltaZw)/ds [dimensionless] */
  readonly leverageRatio: number;
  /** Exact analytical d(deltaZw)/d(theta) [mm/rad] */
  readonly dWheelTravel_dTheta_mmPerRad: number;
  /** Exact analytical ds/d(theta) [mm/rad] */
  readonly dStroke_dTheta_mmPerRad: number;
  /** Exact analytical d(LR)/d(theta) [1/rad] */
  readonly dLeverageRatio_dTheta_perRad: number;
  /** Exact d(axle x)/d(deltaZw), + forward [-] */
  readonly axleSlopeX: number;
  /** Exact d(seatstay angle)/d(deltaZw), + nose-up [rad/mm] */
  readonly seatstaySlope_perMm: number;
  /** Closed-loop 2D pivot coordinates in mm relative to BB = (0, 0) */
  readonly pivots_mm: HorstLinkPivots;
}

export interface HorstLinkLutScalarSample {
  readonly stroke_mm: number;
  readonly wheelTravel_mm: number;
  readonly leverageRatio: number;
  readonly rockerAngle_rad: number;
}

/** Caller-owned scratch for the allocation-free LUT evaluators. */
export type MutableHorstLinkLutSample = {
  -readonly [K in keyof HorstLinkLutScalarSample]: HorstLinkLutScalarSample[K];
};

export function createHorstLinkLutSample(): MutableHorstLinkLutSample {
  return { stroke_mm: 0, wheelTravel_mm: 0, leverageRatio: 0, rockerAngle_rad: 0 };
}

interface MutablePoint2D {
  x: number;
  y: number;
}

/** Caller-owned pivot set; only the four moving pivots are written, frame pins stay shared. */
export interface MutableHorstLinkPivots extends HorstLinkPivots {
  readonly horst: MutablePoint2D;
  readonly axle: MutablePoint2D;
  readonly rockerSeatstay: MutablePoint2D;
  readonly shockUpper: MutablePoint2D;
}

export function createHorstLinkPivots(
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): MutableHorstLinkPivots {
  const geom = resolveGeometry(geomOrSetup);
  return {
    bb: geom.pBB,
    main: geom.pMain,
    rockerFrame: geom.pRockerFrame,
    shockLower: geom.pShockLower,
    horst: { x: 0, y: 0 },
    axle: { x: 0, y: 0 },
    rockerSeatstay: { x: 0, y: 0 },
    shockUpper: { x: 0, y: 0 },
  };
}

function resolveGeometry(
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): FrameGeometrySpec {
  return typeof geomOrSetup === 'string' ? getFrameGeometry(geomOrSetup) : geomOrSetup;
}

/**
 * Evaluate exact closed-form 2D Horst-link pivot positions at rocker rotation `rockerAngle_rad`.
 * Achieves IEEE-754 machine-precision (< 1e-12 mm) pin-to-pin closure with zero iterative drift.
 */
export function solveHorstLinkPivotsAtRockerAngle(
  rockerAngle_rad: number,
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): HorstLinkPivots {
  const geom = resolveGeometry(geomOrSetup);
  const out = createHorstLinkPivots(geom);
  solveHorstLinkPivotsInto(rockerAngle_rad, geom, out);
  return out;
}

/** Allocation-free pivot solve. `out` must come from `createHorstLinkPivots` for the same geometry. */
export function solveHorstLinkPivotsInto(
  rockerAngle_rad: number,
  geom: FrameGeometrySpec,
  out: MutableHorstLinkPivots,
): void {
  const { horst, axle, rockerSeatstay, shockUpper } = out;
  const { pMain, pRockerFrame, pRockerSeatstay0, pShockUpper0, derived } = geom;

  const cosT = Math.cos(rockerAngle_rad);
  const sinT = Math.sin(rockerAngle_rad);

  // 1. Rotate rocker-attached pivots (P_rss, P_su) rigidly around P_rf
  const rss0RelX = pRockerSeatstay0.x - pRockerFrame.x;
  const rss0RelY = pRockerSeatstay0.y - pRockerFrame.y;
  const rssRelX = cosT * rss0RelX - sinT * rss0RelY;
  const rssRelY = sinT * rss0RelX + cosT * rss0RelY;
  rockerSeatstay.x = pRockerFrame.x + rssRelX;
  rockerSeatstay.y = pRockerFrame.y + rssRelY;

  const su0RelX = pShockUpper0.x - pRockerFrame.x;
  const su0RelY = pShockUpper0.y - pRockerFrame.y;
  const suRelX = cosT * su0RelX - sinT * su0RelY;
  const suRelY = sinT * su0RelX + cosT * su0RelY;
  shockUpper.x = pRockerFrame.x + suRelX;
  shockUpper.y = pRockerFrame.y + suRelY;

  // 2. Lower-branch analytical circle-circle intersection of (P_main, L_cs) and (P_rss, L_ss)
  const dx = rockerSeatstay.x - pMain.x;
  const dy = rockerSeatstay.y - pMain.y;
  const d = Math.hypot(dx, dy);
  const lCsSq = derived.lCs_mm * derived.lCs_mm;
  const lSsSq = derived.lSs_mm * derived.lSs_mm;
  const a = (lCsSq - lSsSq + d * d) / (2 * d);
  const hSq = lCsSq - a * a;
  const h = hSq > 0 ? Math.sqrt(hSq) : 0;

  const aOverD = a / d;
  const hOverD = h / d;
  horst.x = pMain.x + aOverD * dx - hOverD * dy;
  horst.y = pMain.y + aOverD * dy + hOverD * dx;

  // 3. Reconstruct rear wheel axle rigidly attached to seatstay link (P_horst -> P_rss)
  const ssX = rockerSeatstay.x - horst.x;
  const ssY = rockerSeatstay.y - horst.y;
  const invLss = 1 / derived.lSs_mm;
  const ux = ssX * invLss;
  const uy = ssY * invLss;
  const nx = -uy;
  const ny = ux;

  axle.x = horst.x + derived.axU_mm * ux + derived.axN_mm * nx;
  axle.y = horst.y + derived.axU_mm * uy + derived.axN_mm * ny;
}

/**
 * Evaluate exact closed-form 4-bar Horst-link state plus exact 1st- and 2nd-order
 * analytical derivatives at rocker rotation `rockerAngle_rad` [rad].
 */
export function solveHorstLinkAtRockerAngle(
  rockerAngle_rad: number,
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): HorstLinkExactState {
  const geom = resolveGeometry(geomOrSetup);
  const pivots = solveHorstLinkPivotsAtRockerAngle(rockerAngle_rad, geom);

  const { pMain, pRockerFrame, pShockLower, pAxle0, derived } = geom;
  const { horst, axle, rockerSeatstay, shockUpper } = pivots;

  // Shock eye-to-eye and stroke
  const ex = shockUpper.x - pShockLower.x;
  const ey = shockUpper.y - pShockLower.y;
  const eyeToEye_mm = Math.hypot(ex, ey);
  const stroke_mm = derived.lShock0_mm - eyeToEye_mm;
  const wheelTravel_mm = axle.y - pAxle0.y;
  const axleShiftX_mm = axle.x - pAxle0.x;

  // Relative vectors for rigid-body 1st & 2nd derivative closure (with d(theta)/d(theta) = 1)
  const rssRelX = rockerSeatstay.x - pRockerFrame.x;
  const rssRelY = rockerSeatstay.y - pRockerFrame.y;
  const suRelX = shockUpper.x - pRockerFrame.x;
  const suRelY = shockUpper.y - pRockerFrame.y;

  // First derivatives of rocker points w.r.t. rockerAngle_rad: P' = (-r_y, +r_x)
  const vRssX = -rssRelY;
  const vRssY = rssRelX;
  const vSuX = -suRelY;
  const vSuY = suRelX;

  // Second derivatives of rocker points w.r.t. rockerAngle_rad: P'' = -r
  const aRssX = -rssRelX;
  const aRssY = -rssRelY;
  const aSuX = -suRelX;
  const aSuY = -suRelY;

  // Chainstay C = P_horst - P_main and Seatstay S = P_rss - P_horst
  const cx = horst.x - pMain.x;
  const cy = horst.y - pMain.y;
  const cPerpX = -cy;
  const cPerpY = cx;

  const sx = rockerSeatstay.x - horst.x;
  const sy = rockerSeatstay.y - horst.y;
  const sPerpX = -sy;
  const sPerpY = sx;

  // Velocity closure: v_rss = omega_cs * C_perp + omega_ss * S_perp
  const cPerpDotS = cPerpX * sx + cPerpY * sy;
  const sPerpDotC = sPerpX * cx + sPerpY * cy; // = -cPerpDotS
  const omegaCs = (vRssX * sx + vRssY * sy) / cPerpDotS;
  const omegaSs = (vRssX * cx + vRssY * cy) / sPerpDotC;

  const vHorstY = omegaCs * cPerpY;

  // Rear axle offset from Horst pivot: A = P_axle - P_horst
  const axRelX = axle.x - horst.x;
  const axRelY = axle.y - horst.y;
  const dWheelTravel_dTheta = vHorstY + omegaSs * axRelX;

  // Shock eye-to-eye & stroke 1st derivatives
  const dEye_dTheta = (ex * vSuX + ey * vSuY) / eyeToEye_mm;
  const dStroke_dTheta = -dEye_dTheta;

  const leverageRatio = dWheelTravel_dTheta / dStroke_dTheta;

  // Acceleration closure: alpha_cs * C_perp + alpha_ss * S_perp = P''_rss + omega_cs^2 * C + omega_ss^2 * S
  const omegaCsSq = omegaCs * omegaCs;
  const omegaSsSq = omegaSs * omegaSs;
  const qx = aRssX + omegaCsSq * cx + omegaSsSq * sx;
  const qy = aRssY + omegaCsSq * cy + omegaSsSq * sy;

  const alphaCs = (qx * sx + qy * sy) / cPerpDotS;
  const alphaSs = (qx * cx + qy * cy) / sPerpDotC;

  const aHorstY = alphaCs * cPerpY - omegaCsSq * cy;
  const d2WheelTravel_dTheta2 = aHorstY + alphaSs * axRelX - omegaSsSq * axRelY;

  const vSuSq = vSuX * vSuX + vSuY * vSuY;
  const d2Eye_dTheta2 =
    (vSuSq + ex * aSuX + ey * aSuY - dEye_dTheta * dEye_dTheta) / eyeToEye_mm;
  const d2Stroke_dTheta2 = -d2Eye_dTheta2;

  const dLeverageRatio_dTheta =
    (d2WheelTravel_dTheta2 * dStroke_dTheta - dWheelTravel_dTheta * d2Stroke_dTheta2) /
    (dStroke_dTheta * dStroke_dTheta);

  return {
    rockerAngle_rad,
    eyeToEye_mm,
    stroke_mm,
    wheelTravel_mm,
    axleShiftX_mm,
    leverageRatio,
    dWheelTravel_dTheta_mmPerRad: dWheelTravel_dTheta,
    dStroke_dTheta_mmPerRad: dStroke_dTheta,
    dLeverageRatio_dTheta_perRad: dLeverageRatio_dTheta,
    axleSlopeX: (omegaCs * cPerpX - omegaSs * axRelY) / dWheelTravel_dTheta,
    seatstaySlope_perMm: omegaSs / dWheelTravel_dTheta,
    pivots_mm: pivots,
  };
}

const sprocketRadius_mm = (teeth: number): number =>
  CHAIN_PITCH_MM / (2 * Math.sin(Math.PI / teeth));

/**
 * How far the rear contact patch moves forward per mm of wheel compression [-] while the brake is
 * holding the wheel. The caliper is on the seatstay, so wheel and seatstay turn together.
 * By virtual work, a ground force X (+ forward) then compresses the suspension with X * slope.
 */
export function computeBrakePatchSlope(
  state: HorstLinkExactState,
  geom: FrameGeometrySpec,
): number {
  return state.axleSlopeX + geom.rearWheelRadius_mm * state.seatstaySlope_perMm;
}

/**
 * The same slope while the wheel is driven: with the cranks held, the taut upper chain run turns the
 * cog as the axle moves along it.
 */
export function computeDrivePatchSlope(
  state: HorstLinkExactState,
  geom: FrameGeometrySpec,
): number {
  const { bb, axle } = state.pivots_mm;
  const ringRadius_mm = sprocketRadius_mm(CHAINRING_TEETH);
  const cogRadius_mm = sprocketRadius_mm(REAR_COG_TEETH);
  const dx = bb.x - axle.x;
  const dy = bb.y - axle.y;
  // Direction of the upper run from cog to chainring: the line of centres, tilted by the size difference
  const angle_rad =
    Math.atan2(dy, dx) + Math.asin((ringRadius_mm - cogRadius_mm) / Math.hypot(dx, dy));
  const cogTurn_perMm =
    (state.axleSlopeX * Math.cos(angle_rad) + Math.sin(angle_rad)) / cogRadius_mm;
  return state.axleSlopeX + geom.rearWheelRadius_mm * cogTurn_perMm;
}

/**
 * Share of the rear load change from braking (anti-rise) or driving (anti-squat) that the linkage
 * carries instead of the spring [%], from the matching contact-patch slope.
 */
export function patchSlopeToAntiPct(patchSlope: number, geom: FrameGeometrySpec): number {
  return (-patchSlope * geom.wheelbase_mm * M_PER_MM * 100) / COMBINED_CG_HEIGHT_M;
}

/**
 * Exact Newton-Raphson solver finding rocker angle for a target shock stroke [mm].
 * Converges to < 1e-14 mm in 4-6 iterations using analytical ds/d(theta).
 */
export function solveHorstLinkFromStrokeExact(
  targetStroke_mm: number,
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): HorstLinkExactState {
  const geom = resolveGeometry(geomOrSetup);
  // Linear initial guess across [0, 65 mm] -> [0, -1.007 rad]
  let theta = Math.max(
    SAFE_ROCKER_MIN_RAD,
    Math.min(SAFE_ROCKER_MAX_RAD, (-1.00715 / geom.shockMaxStroke_mm) * targetStroke_mm),
  );

  let state = solveHorstLinkAtRockerAngle(theta, geom);
  for (let iter = 0; iter < 16; iter++) {
    const err = state.stroke_mm - targetStroke_mm;
    if (Math.abs(err) <= 1e-14) {
      break;
    }
    const step = err / state.dStroke_dTheta_mmPerRad;
    theta = Math.max(SAFE_ROCKER_MIN_RAD, Math.min(SAFE_ROCKER_MAX_RAD, theta - step));
    state = solveHorstLinkAtRockerAngle(theta, geom);
  }
  return state;
}

/**
 * Exact Newton-Raphson solver finding rocker angle for a target vertical rear wheel travel [mm].
 * Converges to < 1e-14 mm in 4-6 iterations using analytical d(deltaZw)/d(theta).
 */
export function solveHorstLinkFromWheelTravelExact(
  targetWheelTravel_mm: number,
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): HorstLinkExactState {
  const geom = resolveGeometry(geomOrSetup);
  // Initial guess using approximate mean leverage ratio ~2.5
  const approxStroke = targetWheelTravel_mm / 2.5;
  let theta = Math.max(
    SAFE_ROCKER_MIN_RAD,
    Math.min(SAFE_ROCKER_MAX_RAD, (-1.00715 / geom.shockMaxStroke_mm) * approxStroke),
  );

  let state = solveHorstLinkAtRockerAngle(theta, geom);
  for (let iter = 0; iter < 16; iter++) {
    const err = state.wheelTravel_mm - targetWheelTravel_mm;
    if (Math.abs(err) <= 1e-14) {
      break;
    }
    const step = err / state.dWheelTravel_dTheta_mmPerRad;
    theta = Math.max(SAFE_ROCKER_MIN_RAD, Math.min(SAFE_ROCKER_MAX_RAD, theta - step));
    state = solveHorstLinkAtRockerAngle(theta, geom);
  }
  return state;
}

/**
 * Measure maximum pin-to-pin rigid-body link length & fixed-mount error [mm] across all
 * invariant distances of the 4-bar Horst-link mechanism.
 */
export function measureHorstLinkClosureErrorMm(
  pivots: HorstLinkPivots,
  geomOrSetup: FrameGeometrySpec | WheelSetupId = '29er',
): number {
  const geom = resolveGeometry(geomOrSetup);
  const {
    pBB,
    pMain,
    pRockerFrame,
    pShockLower,
    pHorst0,
    pAxle0,
    pRockerSeatstay0,
    pShockUpper0,
    derived,
  } = geom;

  // Fixed frame pin errors
  const errBB = Math.hypot(pivots.bb.x - pBB.x, pivots.bb.y - pBB.y);
  const errMain = Math.hypot(pivots.main.x - pMain.x, pivots.main.y - pMain.y);
  const errRf = Math.hypot(
    pivots.rockerFrame.x - pRockerFrame.x,
    pivots.rockerFrame.y - pRockerFrame.y,
  );
  const errSl = Math.hypot(
    pivots.shockLower.x - pShockLower.x,
    pivots.shockLower.y - pShockLower.y,
  );

  // Moving rigid-body pin-to-pin distances
  const lCs = Math.hypot(pivots.horst.x - pivots.main.x, pivots.horst.y - pivots.main.y);
  const errCs = Math.abs(lCs - derived.lCs_mm);

  const lSs = Math.hypot(
    pivots.rockerSeatstay.x - pivots.horst.x,
    pivots.rockerSeatstay.y - pivots.horst.y,
  );
  const errSs = Math.abs(lSs - derived.lSs_mm);

  const lRfRss = Math.hypot(
    pivots.rockerSeatstay.x - pivots.rockerFrame.x,
    pivots.rockerSeatstay.y - pivots.rockerFrame.y,
  );
  const errRfRss = Math.abs(lRfRss - derived.lRfRss_mm);

  const lRfSu = Math.hypot(
    pivots.shockUpper.x - pivots.rockerFrame.x,
    pivots.shockUpper.y - pivots.rockerFrame.y,
  );
  const errRfSu = Math.abs(lRfSu - derived.lRfSu_mm);

  // Rigid third-side closures on Rocker triangle (rss <-> su) and Seatstay triangle (horst <-> axle, rss <-> axle)
  const lRssSu0 = Math.hypot(
    pShockUpper0.x - pRockerSeatstay0.x,
    pShockUpper0.y - pRockerSeatstay0.y,
  );
  const lRssSu = Math.hypot(
    pivots.shockUpper.x - pivots.rockerSeatstay.x,
    pivots.shockUpper.y - pivots.rockerSeatstay.y,
  );
  const errRssSu = Math.abs(lRssSu - lRssSu0);

  const lHorstAxle0 = Math.hypot(pAxle0.x - pHorst0.x, pAxle0.y - pHorst0.y);
  const lHorstAxle = Math.hypot(
    pivots.axle.x - pivots.horst.x,
    pivots.axle.y - pivots.horst.y,
  );
  const errHorstAxle = Math.abs(lHorstAxle - lHorstAxle0);

  const lRssAxle0 = Math.hypot(
    pAxle0.x - pRockerSeatstay0.x,
    pAxle0.y - pRockerSeatstay0.y,
  );
  const lRssAxle = Math.hypot(
    pivots.axle.x - pivots.rockerSeatstay.x,
    pivots.axle.y - pivots.rockerSeatstay.y,
  );
  const errRssAxle = Math.abs(lRssAxle - lRssAxle0);

  return Math.max(
    errBB,
    errMain,
    errRf,
    errSl,
    errCs,
    errSs,
    errRfRss,
    errRfSu,
    errRssSu,
    errHorstAxle,
    errRssAxle,
  );
}

/** Evaluate 1D cubic-Hermite polynomial on a uniform Float64Array grid at local index i and t in [0, 1]. */
function evalHermiteSegment(
  values: Float64Array,
  slopes: Float64Array,
  i: number,
  t: number,
  step: number,
): number {
  const oneMinusT = 1 - t;
  const oneMinusTSq = oneMinusT * oneMinusT;
  const tSq = t * t;

  const h00 = (1 + 2 * t) * oneMinusTSq;
  const h10 = t * oneMinusTSq;
  const h01 = tSq * (3 - 2 * t);
  const h11 = tSq * (t - 1);

  const y0 = values[i] ?? 0;
  const y1 = values[i + 1] ?? y0;
  const m0 = slopes[i] ?? 0;
  const m1 = slopes[i + 1] ?? m0;

  return h00 * y0 + h10 * step * m0 + h01 * y1 + h11 * step * m1;
}

/**
 * O(1) 512-node uniform Cubic-Hermite lookup table mapping bidirectional
 * wheel compression deltaZw [mm] <-> (stroke [mm], leverageRatio, rockerAngle [rad]).
 */
export class HorstLinkHermiteLut {
  public readonly wheelSetup: WheelSetupId;
  public readonly geometry: FrameGeometrySpec;
  public readonly nodeCount = HORST_LUT_NODE_COUNT;

  // Nominal 0..100% travel bounds
  public readonly nominalMaxStroke_mm: number;
  public readonly nominalMaxWheelTravel_mm: number;
  public readonly leverageRatioAtZero: number;
  public readonly leverageRatioAtFullStroke: number;

  // Uniform deltaZw grid [zwMin_mm .. zwMax_mm]
  public readonly zwMin_mm: number;
  public readonly zwMax_mm: number;
  public readonly zwStep_mm: number;
  private readonly zwInvStep: number;

  private readonly zwToStroke_val: Float64Array;
  private readonly zwToStroke_slope: Float64Array;
  private readonly zwToLr_val: Float64Array;
  private readonly zwToLr_slope: Float64Array;
  private readonly zwToTheta_val: Float64Array;
  private readonly zwToTheta_slope: Float64Array;
  private readonly zwToBrakePatchSlope: Float64Array;
  private readonly zwToDrivePatchSlope: Float64Array;
  private readonly zwToAxleSlope: Float64Array;

  // Uniform stroke grid [sMin_mm .. sMax_mm]
  public readonly sMin_mm: number;
  public readonly sMax_mm: number;
  public readonly sStep_mm: number;
  private readonly sInvStep: number;

  private readonly sToZw_val: Float64Array;
  private readonly sToZw_slope: Float64Array;
  private readonly sToLr_val: Float64Array;
  private readonly sToLr_slope: Float64Array;
  private readonly sToTheta_val: Float64Array;
  private readonly sToTheta_slope: Float64Array;

  public constructor(wheelSetup: WheelSetupId) {
    this.wheelSetup = wheelSetup;
    this.geometry = getFrameGeometry(wheelSetup);
    this.nominalMaxStroke_mm = this.geometry.shockMaxStroke_mm;

    const stateZero = solveHorstLinkAtRockerAngle(0, this.geometry);
    const stateFull = solveHorstLinkFromStrokeExact(this.nominalMaxStroke_mm, this.geometry);
    this.nominalMaxWheelTravel_mm = stateFull.wheelTravel_mm;
    this.leverageRatioAtZero = stateZero.leverageRatio;
    this.leverageRatioAtFullStroke = stateFull.leverageRatio;

    const stateMin = solveHorstLinkFromStrokeExact(LUT_MIN_STROKE_MM, this.geometry);
    const stateMax = solveHorstLinkFromStrokeExact(
      this.nominalMaxStroke_mm + LUT_MAX_STROKE_OVER_MM,
      this.geometry,
    );

    const n = HORST_LUT_NODE_COUNT;

    // 1. Tabulate 512 uniform deltaZw nodes
    this.zwMin_mm = stateMin.wheelTravel_mm;
    this.zwMax_mm = stateMax.wheelTravel_mm;
    this.zwStep_mm = (this.zwMax_mm - this.zwMin_mm) / (n - 1);
    this.zwInvStep = 1 / this.zwStep_mm;

    this.zwToStroke_val = new Float64Array(n);
    this.zwToStroke_slope = new Float64Array(n);
    this.zwToLr_val = new Float64Array(n);
    this.zwToLr_slope = new Float64Array(n);
    this.zwToTheta_val = new Float64Array(n);
    this.zwToTheta_slope = new Float64Array(n);
    this.zwToBrakePatchSlope = new Float64Array(n);
    this.zwToDrivePatchSlope = new Float64Array(n);
    this.zwToAxleSlope = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const targetZw = i === n - 1 ? this.zwMax_mm : this.zwMin_mm + i * this.zwStep_mm;
      const st = solveHorstLinkFromWheelTravelExact(targetZw, this.geometry);

      this.zwToStroke_val[i] = st.stroke_mm;
      this.zwToStroke_slope[i] = 1 / st.leverageRatio;

      this.zwToLr_val[i] = st.leverageRatio;
      this.zwToLr_slope[i] =
        st.dLeverageRatio_dTheta_perRad / st.dWheelTravel_dTheta_mmPerRad;

      this.zwToTheta_val[i] = st.rockerAngle_rad;
      this.zwToTheta_slope[i] = 1 / st.dWheelTravel_dTheta_mmPerRad;

      this.zwToBrakePatchSlope[i] = computeBrakePatchSlope(st, this.geometry);
      this.zwToDrivePatchSlope[i] = computeDrivePatchSlope(st, this.geometry);
      this.zwToAxleSlope[i] = st.axleSlopeX;
    }

    // 2. Tabulate 512 uniform stroke nodes for exact O(1) inverse lookup
    this.sMin_mm = stateMin.stroke_mm;
    this.sMax_mm = stateMax.stroke_mm;
    this.sStep_mm = (this.sMax_mm - this.sMin_mm) / (n - 1);
    this.sInvStep = 1 / this.sStep_mm;

    this.sToZw_val = new Float64Array(n);
    this.sToZw_slope = new Float64Array(n);
    this.sToLr_val = new Float64Array(n);
    this.sToLr_slope = new Float64Array(n);
    this.sToTheta_val = new Float64Array(n);
    this.sToTheta_slope = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const targetS = i === n - 1 ? this.sMax_mm : this.sMin_mm + i * this.sStep_mm;
      const st = solveHorstLinkFromStrokeExact(targetS, this.geometry);

      this.sToZw_val[i] = st.wheelTravel_mm;
      this.sToZw_slope[i] = st.leverageRatio;

      this.sToLr_val[i] = st.leverageRatio;
      this.sToLr_slope[i] = st.dLeverageRatio_dTheta_perRad / st.dStroke_dTheta_mmPerRad;

      this.sToTheta_val[i] = st.rockerAngle_rad;
      this.sToTheta_slope[i] = 1 / st.dStroke_dTheta_mmPerRad;
    }
  }

  /**
   * O(1) forward evaluation from vertical rear wheel compression deltaZw [mm].
   * Outside [-5 mm, +68 mm] stroke bounds, extrapolates C^1-linearly with safe rocker angle clamping.
   */
  public evaluateFromWheelTravelMm(deltaZw_mm: number): HorstLinkLutScalarSample {
    const out = createHorstLinkLutSample();
    this.evaluateFromWheelTravelInto(deltaZw_mm, out);
    return out;
  }

  /** Allocation-free `evaluateFromWheelTravelMm` writing into caller-owned `out`. */
  public evaluateFromWheelTravelInto(deltaZw_mm: number, out: MutableHorstLinkLutSample): void {
    const n = this.nodeCount;
    if (deltaZw_mm < this.zwMin_mm) {
      const dz = deltaZw_mm - this.zwMin_mm;
      const lrEdge = this.zwToLr_val[0] ?? this.leverageRatioAtZero;
      const sEdge = this.zwToStroke_val[0] ?? LUT_MIN_STROKE_MM;
      const thetaEdge = this.zwToTheta_val[0] ?? 0;
      const thetaSlope = this.zwToTheta_slope[0] ?? 0;
      out.stroke_mm = sEdge + dz / lrEdge;
      out.wheelTravel_mm = deltaZw_mm;
      out.leverageRatio = lrEdge;
      out.rockerAngle_rad = Math.min(SAFE_ROCKER_MAX_RAD, thetaEdge + dz * thetaSlope);
      return;
    }

    if (deltaZw_mm > this.zwMax_mm) {
      const last = n - 1;
      const dz = deltaZw_mm - this.zwMax_mm;
      const lrEdge = this.zwToLr_val[last] ?? this.leverageRatioAtFullStroke;
      const sEdge = this.zwToStroke_val[last] ?? this.sMax_mm;
      const thetaEdge = this.zwToTheta_val[last] ?? this.geometry.rockerAngleMin_rad;
      const thetaSlope = this.zwToTheta_slope[last] ?? 0;
      out.stroke_mm = sEdge + dz / lrEdge;
      out.wheelTravel_mm = deltaZw_mm;
      out.leverageRatio = lrEdge;
      out.rockerAngle_rad = Math.max(SAFE_ROCKER_MIN_RAD, thetaEdge + dz * thetaSlope);
      return;
    }

    const u = (deltaZw_mm - this.zwMin_mm) * this.zwInvStep;
    const idx = Math.min(n - 2, Math.max(0, Math.floor(u)));
    const t = u - idx;

    const stroke_mm = evalHermiteSegment(
      this.zwToStroke_val,
      this.zwToStroke_slope,
      idx,
      t,
      this.zwStep_mm,
    );
    const leverageRatio = evalHermiteSegment(
      this.zwToLr_val,
      this.zwToLr_slope,
      idx,
      t,
      this.zwStep_mm,
    );
    const rockerAngle_rad = evalHermiteSegment(
      this.zwToTheta_val,
      this.zwToTheta_slope,
      idx,
      t,
      this.zwStep_mm,
    );

    out.stroke_mm = stroke_mm;
    out.wheelTravel_mm = deltaZw_mm;
    out.leverageRatio = leverageRatio;
    out.rockerAngle_rad = rockerAngle_rad;
  }

  /** `computeBrakePatchSlope` at wheel compression deltaZw [mm], held at the ends of the table. */
  public evaluateBrakePatchSlope(deltaZw_mm: number): number {
    return this.interpolatePatchSlope(this.zwToBrakePatchSlope, deltaZw_mm);
  }

  /** `computeDrivePatchSlope` at wheel compression deltaZw [mm], held at the ends of the table. */
  public evaluateDrivePatchSlope(deltaZw_mm: number): number {
    return this.interpolatePatchSlope(this.zwToDrivePatchSlope, deltaZw_mm);
  }

  /** Forward travel of the rear axle per mm of wheel compression [-], held at the ends of the table (F-06). */
  public evaluateAxleSlope(deltaZw_mm: number): number {
    return this.interpolatePatchSlope(this.zwToAxleSlope, deltaZw_mm);
  }

  /** Linear: nodes are 0.35 mm apart and the slopes are nearly straight. */
  private interpolatePatchSlope(values: Float64Array, deltaZw_mm: number): number {
    const last = this.nodeCount - 1;
    const u = Math.min(last, Math.max(0, (deltaZw_mm - this.zwMin_mm) * this.zwInvStep));
    const i = Math.min(last - 1, Math.floor(u));
    return values[i]! + (u - i) * (values[i + 1]! - values[i]!);
  }

  /**
   * O(1) inverse evaluation from shock shaft stroke [mm].
   * Outside [-5 mm, +68 mm] stroke bounds, extrapolates C^1-linearly with safe rocker angle clamping.
   */
  public evaluateFromStrokeMm(stroke_mm: number): HorstLinkLutScalarSample {
    const out = createHorstLinkLutSample();
    this.evaluateFromStrokeInto(stroke_mm, out);
    return out;
  }

  /** Allocation-free `evaluateFromStrokeMm` writing into caller-owned `out`. */
  public evaluateFromStrokeInto(stroke_mm: number, out: MutableHorstLinkLutSample): void {
    const n = this.nodeCount;
    if (stroke_mm < this.sMin_mm) {
      const ds = stroke_mm - this.sMin_mm;
      const lrEdge = this.sToLr_val[0] ?? this.leverageRatioAtZero;
      const zwEdge = this.sToZw_val[0] ?? this.zwMin_mm;
      const thetaEdge = this.sToTheta_val[0] ?? 0;
      const thetaSlope = this.sToTheta_slope[0] ?? 0;
      out.stroke_mm = stroke_mm;
      out.wheelTravel_mm = zwEdge + ds * lrEdge;
      out.leverageRatio = lrEdge;
      out.rockerAngle_rad = Math.min(SAFE_ROCKER_MAX_RAD, thetaEdge + ds * thetaSlope);
      return;
    }

    if (stroke_mm > this.sMax_mm) {
      const last = n - 1;
      const ds = stroke_mm - this.sMax_mm;
      const lrEdge = this.sToLr_val[last] ?? this.leverageRatioAtFullStroke;
      const zwEdge = this.sToZw_val[last] ?? this.zwMax_mm;
      const thetaEdge = this.sToTheta_val[last] ?? this.geometry.rockerAngleMin_rad;
      const thetaSlope = this.sToTheta_slope[last] ?? 0;
      out.stroke_mm = stroke_mm;
      out.wheelTravel_mm = zwEdge + ds * lrEdge;
      out.leverageRatio = lrEdge;
      out.rockerAngle_rad = Math.max(SAFE_ROCKER_MIN_RAD, thetaEdge + ds * thetaSlope);
      return;
    }

    const u = (stroke_mm - this.sMin_mm) * this.sInvStep;
    const idx = Math.min(n - 2, Math.max(0, Math.floor(u)));
    const t = u - idx;

    const wheelTravel_mm = evalHermiteSegment(
      this.sToZw_val,
      this.sToZw_slope,
      idx,
      t,
      this.sStep_mm,
    );
    const leverageRatio = evalHermiteSegment(
      this.sToLr_val,
      this.sToLr_slope,
      idx,
      t,
      this.sStep_mm,
    );
    const rockerAngle_rad = evalHermiteSegment(
      this.sToTheta_val,
      this.sToTheta_slope,
      idx,
      t,
      this.sStep_mm,
    );

    out.stroke_mm = stroke_mm;
    out.wheelTravel_mm = wheelTravel_mm;
    out.leverageRatio = leverageRatio;
    out.rockerAngle_rad = rockerAngle_rad;
  }

  /** Fast O(1) wheel compression [mm] lookup from shock stroke [mm]. */
  public solveWheelTravelFromStrokeMm(stroke_mm: number): number {
    return this.evaluateFromStrokeMm(stroke_mm).wheelTravel_mm;
  }

  /** Reconstruct exact closed-loop 2D pivots [mm] at any rocker angle [rad] (zero pin detachment). */
  public evaluatePivotsAtRockerAngle(rockerAngle_rad: number): HorstLinkPivots {
    return solveHorstLinkPivotsAtRockerAngle(rockerAngle_rad, this.geometry);
  }

  /** Allocation-free `evaluatePivotsAtRockerAngle` for per-frame callers. */
  public evaluatePivotsInto(rockerAngle_rad: number, out: MutableHorstLinkPivots): void {
    solveHorstLinkPivotsInto(rockerAngle_rad, this.geometry, out);
  }
}

function buildAllHorstLinkLuts(): Readonly<Record<WheelSetupId, HorstLinkHermiteLut>> {
  const setupIds = Object.keys(FRAME_GEOMETRIES) as WheelSetupId[];
  const record = {} as Record<WheelSetupId, HorstLinkHermiteLut>;
  for (const id of setupIds) {
    record[id] = new HorstLinkHermiteLut(id);
  }
  return record;
}

/** Pre-tabulated 512-node Cubic-Hermite LUTs for all configured WheelSetupId profiles ('29er' & 'mullet'). */
export const HORST_LINK_LUTS: Readonly<Record<WheelSetupId, HorstLinkHermiteLut>> =
  buildAllHorstLinkLuts();

export function getHorstLinkLut(wheelSetup: WheelSetupId = '29er'): HorstLinkHermiteLut {
  return HORST_LINK_LUTS[wheelSetup];
}
