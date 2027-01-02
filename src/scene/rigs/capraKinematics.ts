/**
 * Pose maths for the experimental Capra model. Pure and allocation-free: every part is a rigid 2D
 * motion in the x-y plane, applied to geometry modelled in the unloaded rest pose.
 * Appearance only; nothing here feeds the physics.
 */

import type { WheelSetupId } from '../../types/contracts';
import {
  CAPRA_FORK_UP,
  CAPRA_HOSE_MM,
  CAPRA_PIVOTS,
  CAPRA_POSES,
  CAPRA_TYRE_RADIUS_MM,
} from './capraPoses';
import { FOX38_DIM } from './rigTypes';

/** A point p of a part at rest moves to rot(p, angle) + (x, y). Lengths in mm, angle in rad. */
export interface CapraPartPose {
  x: number;
  y: number;
  angle: number;
}

export const CAPRA_PARTS = [
  'chainstay',
  'seatstay',
  'rocker',
  'shockBody',
  'clevis',
  'rearWheel',
  'derailleur',
  'forkLower',
  'frontWheel',
] as const;

export type CapraPartName = (typeof CAPRA_PARTS)[number];
export type CapraPose = Readonly<Record<CapraPartName, CapraPartPose>>;

export function createCapraPose(): CapraPose {
  return Object.fromEntries(
    CAPRA_PARTS.map((name) => [name, { x: 0, y: 0, angle: 0 }]),
  ) as unknown as CapraPose;
}

const { main: M, horst0: H0, rockerSeatstay0: S0, rockerFrame: R } = CAPRA_PIVOTS;
const { shockUpper0: U0, shockLower: F, axle0: A0 } = CAPRA_PIVOTS;

const CHAINSTAY_ANGLE0 = Math.atan2(H0[1] - M[1], H0[0] - M[0]);
const SEATSTAY_ANGLE0 = Math.atan2(S0[1] - H0[1], S0[0] - H0[0]);
const ROCKER_ANGLE0 = Math.atan2(S0[1] - R[1], S0[0] - R[0]);
const SHOCK_ANGLE0 = Math.atan2(U0[1] - F[1], U0[0] - F[0]);

const FORK_ANGLE = Math.atan2(-CAPRA_FORK_UP[0], CAPRA_FORK_UP[1]);
const FORK_OFFSET_MM = FOX38_DIM.axleOffset_m * 1000;
const FORK_A2C_MM = FOX38_DIM.axleToCrown0_m * 1000;

/** Where the CAD fork's origin (its crown) goes, so that its axle lands on the front axle. */
export const CAPRA_FORK_MOUNT = {
  x:
    CAPRA_PIVOTS.frontAxle0[0] -
    (Math.cos(FORK_ANGLE) * FORK_OFFSET_MM + Math.sin(FORK_ANGLE) * FORK_A2C_MM),
  y:
    CAPRA_PIVOTS.frontAxle0[1] -
    (Math.sin(FORK_ANGLE) * FORK_OFFSET_MM - Math.cos(FORK_ANGLE) * FORK_A2C_MM),
  angle: FORK_ANGLE,
} as const;

/**
 * Where a CAD shock's origin (its upper eyelet) goes: the frame mount. Its local -Y points at the
 * clevis; add `shockBody.angle` of the pose to `angle` as the linkage moves.
 */
export const CAPRA_SHOCK_MOUNT = { x: F[0], y: F[1], angle: SHOCK_ANGLE0 + Math.PI / 2 } as const;

/** The pose table ends here; a shock drawn further in would leave its clevis. */
export const CAPRA_MAX_STROKE_MM = CAPRA_POSES[CAPRA_POSES.length - 1]![0];

/** Rotate by `angle` about the rest point (fromX, fromY), which lands on (toX, toY). */
function setPivot(
  out: CapraPartPose,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  angle: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  out.x = toX - (cos * fromX - sin * fromY);
  out.y = toY - (sin * fromX + cos * fromY);
  out.angle = angle;
}

function setSlide(out: CapraPartPose, x: number, y: number): void {
  out.x = x;
  out.y = y;
  out.angle = 0;
}

/** Writes every moving part's pose into `out`. The rear stroke is clamped to the table. */
export function solveCapraPose(
  rearStroke_mm: number,
  frontStroke_mm: number,
  out: CapraPose,
): CapraPose {
  const last = CAPRA_POSES.length - 1;
  let i = 1;
  while (i < last && CAPRA_POSES[i]![0] < rearStroke_mm) {
    i += 1;
  }
  const a = CAPRA_POSES[i - 1]!;
  const b = CAPRA_POSES[i]!;
  const t = Math.min(1, Math.max(0, (rearStroke_mm - a[0]) / (b[0] - a[0])));
  const hx = a[1] + (b[1] - a[1]) * t;
  const hy = a[2] + (b[2] - a[2]) * t;
  const sx = a[3] + (b[3] - a[3]) * t;
  const sy = a[4] + (b[4] - a[4]) * t;

  setPivot(out.chainstay, M[0], M[1], M[0], M[1], Math.atan2(hy - M[1], hx - M[0]) - CHAINSTAY_ANGLE0);

  // The seatstay carries the rear axle and the upper shock eye
  const stay = Math.atan2(sy - hy, sx - hx) - SEATSTAY_ANGLE0;
  setPivot(out.seatstay, H0[0], H0[1], hx, hy, stay);
  const cos = Math.cos(stay);
  const sin = Math.sin(stay);
  const ux = hx + cos * (U0[0] - H0[0]) - sin * (U0[1] - H0[1]);
  const uy = hy + sin * (U0[0] - H0[0]) + cos * (U0[1] - H0[1]);
  const ax = hx + cos * (A0[0] - H0[0]) - sin * (A0[1] - H0[1]);
  const ay = hy + sin * (A0[0] - H0[0]) + cos * (A0[1] - H0[1]);

  setPivot(out.rocker, R[0], R[1], R[0], R[1], Math.atan2(sy - R[1], sx - R[0]) - ROCKER_ANGLE0);

  const shock = Math.atan2(uy - F[1], ux - F[0]) - SHOCK_ANGLE0;
  setPivot(out.shockBody, F[0], F[1], F[0], F[1], shock);
  setPivot(out.clevis, U0[0], U0[1], ux, uy, shock);

  setSlide(out.rearWheel, ax - A0[0], ay - A0[1]);
  setSlide(out.derailleur, ax - A0[0], ay - A0[1]);

  const forkX = CAPRA_FORK_UP[0] * frontStroke_mm;
  const forkY = CAPRA_FORK_UP[1] * frontStroke_mm;
  setSlide(out.forkLower, forkX, forkY);
  setSlide(out.frontWheel, forkX, forkY);
  return out;
}

/**
 * How the model stands on the ground with each wheel setup. It is modelled as a mullet; on a 29er
 * the rear rim and tyre grow to the front's size, while on 27.5" the front shrinks to the rear's
 * size, and the bike pitches to keep both tyres on the ground.
 */
export function getCapraStance(wheelSetup: WheelSetupId) {
  const { front: modelledFront, rear: modelledRear } = CAPRA_TYRE_RADIUS_MM;
  const front = wheelSetup === '27.5' ? modelledRear : modelledFront;
  const rear = wheelSetup === '29er' ? modelledFront : modelledRear;
  const { axle0, frontAxle0 } = CAPRA_PIVOTS;
  const bbFront = front - frontAxle0[1];
  const pitch_rad = (bbFront - (rear - axle0[1])) / (frontAxle0[0] - axle0[0]);
  return {
    bbHeight_mm: bbFront - frontAxle0[0] * pitch_rad,
    pitch_rad,
    frontRimScale: front / modelledFront,
    rearRimScale: rear / modelledRear,
  };
}

/**
 * Stretches the lower front brake hose, as a 4x4 column-major matrix: its top stays at the crown
 * and its end rides up the fork axis with the caliper, the points between in proportion.
 */
export function setCapraHoseMatrix(elements: number[], frontStroke_m: number): void {
  const [ux, uy] = CAPRA_FORK_UP;
  const top_m = CAPRA_HOSE_MM.top / 1000;
  const k = frontStroke_m / (top_m - CAPRA_HOSE_MM.bottom / 1000);
  elements[0] = 1 - ux * ux * k;
  elements[1] = -uy * ux * k;
  elements[4] = -ux * uy * k;
  elements[5] = 1 - uy * uy * k;
  elements[12] = ux * k * top_m;
  elements[13] = uy * k * top_m;
}
