/**
 * Dual 29er / Mullet Frame Geometry & Exact 4-Bar Horst-Link Coordinates (M2-01)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.7 & §2.9 (Table A)
 *
 * All 2D frame coordinates are in millimetres relative to Bottom Bracket BB = (0, 0),
 * with +X forward and +Y upward.
 */

import type { Point2D, VerificationTag, WheelSetupId } from '../../types/contracts';
import { DEG_TO_RAD } from './oemSpecs';

export interface HorstLinkPrimaryGeometry {
  readonly wheelSetup: WheelSetupId;
  readonly referenceFrame: string;
  /** Head-tube angle measured from horizontal [deg] */
  readonly hta_deg: number;
  /** Head-tube angle measured from horizontal [rad] */
  readonly hta_rad: number;
  /** Unloaded fork motion ratio sin(HTA) */
  readonly forkMotionRatio: number;
  /** Nominal rear shock eye-to-eye at full extension [mm] */
  readonly shockEyeToEye0_mm: number;
  /** Nominal rear shock stroke [mm] */
  readonly shockMaxStroke_mm: number;
  /** Minimum shock eye-to-eye at full compression [mm] */
  readonly shockEyeToEyeMin_mm: number;
  /** Bottom bracket datum [mm] */
  readonly pBB: Point2D;
  /** Main chainstay pivot (fixed on front triangle) [mm] */
  readonly pMain: Point2D;
  /** Rocker-frame pivot on seat tube (fixed on front triangle) [mm] */
  readonly pRockerFrame: Point2D;
  /** Lower shock eyelet mount (fixed on front triangle) [mm] */
  readonly pShockLower: Point2D;
  /** Horst chainstay-seatstay pivot at s = 0 [mm] */
  readonly pHorst0: Point2D;
  /** Rear wheel axle at s = 0 [mm] */
  readonly pAxle0: Point2D;
  /** Rocker-seatstay pivot at s = 0 [mm] */
  readonly pRockerSeatstay0: Point2D;
  /** Upper shock eyelet on rocker at s = 0 [mm] */
  readonly pShockUpper0: Point2D;
  /** Rear wheel rolling radius [mm] */
  readonly rearWheelRadius_mm: number;
  /** Front wheel rolling radius [mm] */
  readonly frontWheelRadius_mm: number;
  /** Nominal wheelbase [mm] */
  readonly wheelbase_mm: number;
  /** Bottom bracket height above ground datum [mm] */
  readonly bbHeight_mm: number;
  /** Rocker sweep lower bound [rad] (clockwise rotation around pRockerFrame) */
  readonly rockerAngleMin_rad: number;
  /** Rocker sweep upper bound [rad] (unloaded s = 0) */
  readonly rockerAngleMax_rad: number;
  /** Verification tag for rear axle offset */
  readonly axleOffsetTag: VerificationTag;
}

export interface DerivedHorstLinkLengths {
  /** Chainstay link length |P_horst - P_main| [mm] */
  readonly lCs_mm: number;
  /** Seatstay link length |P_rss - P_horst| [mm] */
  readonly lSs_mm: number;
  /** Rocker arm length to seatstay pivot |P_rss - P_rf| [mm] */
  readonly lRfRss_mm: number;
  /** Rocker arm length to upper shock eyelet |P_su - P_rf| [mm] */
  readonly lRfSu_mm: number;
  /** Exact unloaded shock eye-to-eye |P_su0 - P_sl| [mm] */
  readonly lShock0_mm: number;
  /** Local seatstay projection along unit vector u_ss from P_horst to P_axle [mm] */
  readonly axU_mm: number;
  /** Local seatstay projection along normal vector n_ss (-u_y, u_x) from P_horst to P_axle [mm] */
  readonly axN_mm: number;
}

export interface FrameGeometrySpec extends HorstLinkPrimaryGeometry {
  readonly derived: DerivedHorstLinkLengths;
}

// Shared closed-loop 4-bar front-triangle & rocker coordinates (§2.7)
const SHARED_P_BB: Point2D = { x: 0.0, y: 0.0 };
const SHARED_P_MAIN: Point2D = { x: -55.0, y: 62.0 };
const SHARED_P_RF: Point2D = { x: -75.0, y: 279.7 };
const SHARED_P_SL: Point2D = { x: -13.4342, y: 103.0305 };
const SHARED_P_HORST0: Point2D = { x: -426.0, y: 14.0 };
const SHARED_P_RSS0: Point2D = { x: -210.0, y: 269.2 };
const SHARED_P_SU0: Point2D = { x: -27.5, y: 332.6 };

const SHARED_HTA_DEG = 63.9;
const SHARED_HTA_RAD = SHARED_HTA_DEG * DEG_TO_RAD;
const SHARED_SHOCK_E2E0_MM = 230.0;
const SHARED_SHOCK_STROKE_MM = 65.0;

/**
 * Derive invariant link lengths and local seatstay axle projections directly via
 * Math.hypot and dot-products from unloaded primary coordinates so pin-to-pin closure
 * holds to IEEE-754 machine precision (< 1e-12 mm).
 */
export function deriveHorstLinkLengths(geom: HorstLinkPrimaryGeometry): DerivedHorstLinkLengths {
  const lCs_mm = Math.hypot(
    geom.pHorst0.x - geom.pMain.x,
    geom.pHorst0.y - geom.pMain.y,
  );
  const ssDx = geom.pRockerSeatstay0.x - geom.pHorst0.x;
  const ssDy = geom.pRockerSeatstay0.y - geom.pHorst0.y;
  const lSs_mm = Math.hypot(ssDx, ssDy);

  const lRfRss_mm = Math.hypot(
    geom.pRockerSeatstay0.x - geom.pRockerFrame.x,
    geom.pRockerSeatstay0.y - geom.pRockerFrame.y,
  );
  const lRfSu_mm = Math.hypot(
    geom.pShockUpper0.x - geom.pRockerFrame.x,
    geom.pShockUpper0.y - geom.pRockerFrame.y,
  );
  const lShock0_mm = Math.hypot(
    geom.pShockUpper0.x - geom.pShockLower.x,
    geom.pShockUpper0.y - geom.pShockLower.y,
  );

  // Unit tangent u_ss along seatstay (P_horst -> P_rss) and CCW normal n_ss = (-u_y, u_x)
  const ux = ssDx / lSs_mm;
  const uy = ssDy / lSs_mm;
  const nx = -uy;
  const ny = ux;

  const axDx = geom.pAxle0.x - geom.pHorst0.x;
  const axDy = geom.pAxle0.y - geom.pHorst0.y;
  const axU_mm = axDx * ux + axDy * uy;
  const axN_mm = axDx * nx + axDy * ny;

  return {
    lCs_mm,
    lSs_mm,
    lRfRss_mm,
    lRfSu_mm,
    lShock0_mm,
    axU_mm,
    axN_mm,
  };
}

const FRAME_GEOMETRY_29ER_PRIMARY: HorstLinkPrimaryGeometry = {
  wheelSetup: '29er',
  // Generic standard 4-bar Horst-link enduro design (2.80 -> 2.22:1, 161.5 mm travel, 230x65 shock) (#90)
  referenceFrame: 'Standard 4-Bar Horst-Link Enduro (29er, Size L)',
  hta_deg: SHARED_HTA_DEG,
  hta_rad: SHARED_HTA_RAD,
  forkMotionRatio: Math.sin(SHARED_HTA_RAD),
  shockEyeToEye0_mm: SHARED_SHOCK_E2E0_MM,
  shockMaxStroke_mm: SHARED_SHOCK_STROKE_MM,
  shockEyeToEyeMin_mm: SHARED_SHOCK_E2E0_MM - SHARED_SHOCK_STROKE_MM, // 165.0 mm
  pBB: SHARED_P_BB,
  pMain: SHARED_P_MAIN,
  pRockerFrame: SHARED_P_RF,
  pShockLower: SHARED_P_SL,
  pHorst0: SHARED_P_HORST0,
  pAxle0: { x: -440.0, y: 28.0 }, // [CALIBRATED ESTIMATE] 440 mm CS, 28 mm BB drop (#90)
  pRockerSeatstay0: SHARED_P_RSS0,
  pShockUpper0: SHARED_P_SU0,
  rearWheelRadius_mm: 372.0,
  frontWheelRadius_mm: 372.0,
  wheelbase_mm: 1266.0,
  bbHeight_mm: 344.0,
  rockerAngleMin_rad: -1.02,
  rockerAngleMax_rad: 0.0,
  axleOffsetTag: 'CALIBRATED_ESTIMATE',
};

const FRAME_GEOMETRY_MULLET_PRIMARY: HorstLinkPrimaryGeometry = {
  wheelSetup: 'mullet',
  // Generic standard 4-bar Horst-link enduro design (2.80 -> 2.22:1, 161.5 mm travel, 230x65 shock) (#90)
  referenceFrame: 'Standard 4-Bar Horst-Link Enduro (Mullet, Size L)',
  hta_deg: SHARED_HTA_DEG, // Preserves fork frame baseline
  hta_rad: SHARED_HTA_RAD,
  forkMotionRatio: Math.sin(SHARED_HTA_RAD),
  shockEyeToEye0_mm: SHARED_SHOCK_E2E0_MM,
  shockMaxStroke_mm: SHARED_SHOCK_STROKE_MM,
  shockEyeToEyeMin_mm: SHARED_SHOCK_E2E0_MM - SHARED_SHOCK_STROKE_MM, // 165.0 mm
  pBB: SHARED_P_BB,
  pMain: SHARED_P_MAIN,
  pRockerFrame: SHARED_P_RF,
  pShockLower: SHARED_P_SL,
  pHorst0: SHARED_P_HORST0,
  pAxle0: { x: -435.0, y: 9.0 }, // [CALIBRATED ESTIMATE] preserves 344 mm BB height w/ 353 mm rear radius
  pRockerSeatstay0: SHARED_P_RSS0,
  pShockUpper0: SHARED_P_SU0,
  rearWheelRadius_mm: 353.0, // [CALIBRATED ESTIMATE] 27.5" rear wheel (~19 mm smaller)
  frontWheelRadius_mm: 372.0,
  wheelbase_mm: 1269.0, // [CALIBRATED ESTIMATE] standard Size L mullet enduro wheelbase
  bbHeight_mm: 344.0,
  rockerAngleMin_rad: -1.02,
  rockerAngleMax_rad: 0.0,
  axleOffsetTag: 'CALIBRATED_ESTIMATE',
};

const FRAME_GEOMETRY_275_PRIMARY: HorstLinkPrimaryGeometry = {
  wheelSetup: '27.5',
  // Generic standard 4-bar Horst-link enduro design (2.80 -> 2.22:1, 161.5 mm travel, 230x65 shock) (T-11 / #131)
  referenceFrame: 'Standard 4-Bar Horst-Link Enduro (27.5", Size L)',
  hta_deg: SHARED_HTA_DEG,
  hta_rad: SHARED_HTA_RAD,
  forkMotionRatio: Math.sin(SHARED_HTA_RAD),
  shockEyeToEye0_mm: SHARED_SHOCK_E2E0_MM,
  shockMaxStroke_mm: SHARED_SHOCK_STROKE_MM,
  shockEyeToEyeMin_mm: SHARED_SHOCK_E2E0_MM - SHARED_SHOCK_STROKE_MM, // 165.0 mm
  pBB: SHARED_P_BB,
  pMain: SHARED_P_MAIN,
  pRockerFrame: SHARED_P_RF,
  pShockLower: SHARED_P_SL,
  pHorst0: SHARED_P_HORST0,
  pAxle0: { x: -435.0, y: 9.0 }, // [CALIBRATED ESTIMATE] 435 mm CS, preserves 344 mm BB height w/ 353 mm 27.5" wheels
  pRockerSeatstay0: SHARED_P_RSS0,
  pShockUpper0: SHARED_P_SU0,
  rearWheelRadius_mm: 353.0, // [CALIBRATED ESTIMATE] 27.5" rear wheel (~19 mm smaller than 29")
  frontWheelRadius_mm: 353.0, // [CALIBRATED ESTIMATE] 27.5" front wheel (~19 mm smaller than 29")
  wheelbase_mm: 1255.0, // [CALIBRATED ESTIMATE] Size L 27.5" enduro wheelbase w/ shorter 27.5" fork A2C
  bbHeight_mm: 344.0,
  rockerAngleMin_rad: -1.02,
  rockerAngleMax_rad: 0.0,
  axleOffsetTag: 'CALIBRATED_ESTIMATE',
};

export const FRAME_GEOMETRIES: Readonly<Record<WheelSetupId, FrameGeometrySpec>> = {
  '29er': {
    ...FRAME_GEOMETRY_29ER_PRIMARY,
    derived: deriveHorstLinkLengths(FRAME_GEOMETRY_29ER_PRIMARY),
  },
  mullet: {
    ...FRAME_GEOMETRY_MULLET_PRIMARY,
    derived: deriveHorstLinkLengths(FRAME_GEOMETRY_MULLET_PRIMARY),
  },
  '27.5': {
    ...FRAME_GEOMETRY_275_PRIMARY,
    derived: deriveHorstLinkLengths(FRAME_GEOMETRY_275_PRIMARY),
  },
};

export function getFrameGeometry(wheelSetup: WheelSetupId = '29er'): FrameGeometrySpec {
  return FRAME_GEOMETRIES[wheelSetup];
}
