/**
 * 8 Deterministic Trail Scenarios z_r(d) + External G-Load g_ext(t) (M2-05)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.3 & §2.9 (Table A per-setup wheel radii)
 */

import type {
  SuspensionEnd,
  TerrainSample,
  TrailScenarioId,
  WheelSetupId,
} from '../../types/contracts';
import { BRAKING_DECEL_G, WHEEL_SETUP_CHASSIS_PROFILES } from '../constants/oemSpecs';
import { type AxlePath, buildAxlePath, readAxlePathInto } from './axlePath';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Smooth raised window returning 1 inside [start+ramp, end-ramp], fading smoothly to 0 outside. */
function smoothWindow(x: number, start: number, end: number, ramp: number): number {
  if (x <= start || x >= end) return 0;
  const rising = smoothstep01((x - start) / ramp);
  const falling = smoothstep01((end - x) / ramp);
  return rising * falling;
}

/** Length of the trailing cosine ramp behind a square edge [m]. */
const SQUARE_EDGE_TAIL_M = 0.8;

interface SquareEdge {
  readonly onset_m: number;
  readonly height_m: number;
  /** Length of the flat top before the trailing ramp [m]. */
  readonly top_m: number;
}

// Flat-top lengths are course layout [CALIBRATED ESTIMATE]
const SQUARE_EDGE_HITS: readonly SquareEdge[] = [
  { onset_m: 5.0, height_m: 0.055, top_m: 0.23 },
  { onset_m: 9.5, height_m: 0.085, top_m: 0.28 },
  { onset_m: 14.5, height_m: 0.115, top_m: 0.33 },
];
const MIXED_ROOT_HITS: readonly SquareEdge[] = [
  { onset_m: 48.0, height_m: 0.055, top_m: 0.23 },
  { onset_m: 53.25, height_m: 0.08, top_m: 0.28 },
  { onset_m: 58.5, height_m: 0.105, top_m: 0.32 },
];

/** Square-edge bump: vertical step up, flat top, cosine ramp back down. */
function squareEdgeBump(d: number, { onset_m, height_m, top_m }: SquareEdge): number {
  const topEnd = onset_m + top_m;
  if (d < onset_m || d >= topEnd + SQUARE_EDGE_TAIL_M) return 0;
  if (d <= topEnd) return height_m;
  return height_m * 0.5 * (1.0 + Math.cos((Math.PI * (d - topEnd)) / SQUARE_EDGE_TAIL_M));
}

/** 18 rectified half-sine washboard bumps (lambda = 0.55 m, H = 0.042 m). */
const BRAKING_START_M = 4.0;
const BRAKING_WAVELENGTH_M = 0.55;
const BRAKING_BUMP_COUNT = 18;
const BRAKING_END_M = BRAKING_START_M + BRAKING_BUMP_COUNT * BRAKING_WAVELENGTH_M; // 13.9 m
const BRAKING_HEIGHT_M = 0.042;

const BERMS_WAVELENGTH_M = 8.0;
/** The two corners of the berm course [m]: 1.4 s each at 7.5 m/s, at any speed (#161) [CALIBRATED ESTIMATE] */
const BERMS_CORNERS_M = [
  [9.0, 19.5],
  [33.0, 43.5],
] as const;
export const BERMS_CORNER_G = 1.35;

// Mixed Enduro course layout [m], equal to the §2.3 segment times at 7.5 m/s [CALIBRATED ESTIMATE]
const MIXED_CHATTER_START_M = 7.5; // 1.0 s
const MIXED_CHATTER_END_M = 26.25; // 3.5 s
const MIXED_BERM_START_M = 30.0; // 4.0 s
const MIXED_BERM_END_M = 43.5; // 5.8 s
const MIXED_ROOTS_START_M = 47.25; // 6.3 s
const MIXED_ROOTS_END_M = 63.75; // 8.5 s
const MIXED_DROP_M = 67.5; // 9.0 s
const MIXED_DROP_HEIGHT_M = 1.2;
export const MIXED_BERM_CORNER_G = 1.2;

/** Half-sine envelope over the Mixed Enduro berm, shared by its roller and its cornering load. */
function mixedBermEnvelope(d_m: number): number {
  if (d_m <= MIXED_BERM_START_M || d_m >= MIXED_BERM_END_M) return 0;
  return Math.sin((Math.PI * (d_m - MIXED_BERM_START_M)) / (MIXED_BERM_END_M - MIXED_BERM_START_M));
}

const MIXED_BERM_SECTIONS_M = [[MIXED_BERM_START_M, MIXED_BERM_END_M]] as const;
const NO_BERM_SECTIONS_M = [] as const;

/** Stretches of a course [start_m, end_m] that carry a berm's cornering load, for display. */
export function getBermSections_m(
  scenarioId: TrailScenarioId,
): readonly (readonly [number, number])[] {
  if (scenarioId === 'bermsGOuts') return BERMS_CORNERS_M;
  return scenarioId === 'mixedEnduro' ? MIXED_BERM_SECTIONS_M : NO_BERM_SECTIONS_M;
}

/**
 * Angle of the berm's bank, and so of the bike leaning on it, at distance d_m [rad]; 0 off the berms.
 * For display only. The peak is the lean at which a banked corner loads the bike by 1 + the corner's
 * peak g: the extra vertical load the solver applies. sin² eases it in and out with no step in the
 * angle or its rate.
 */
export function getBermLean_rad(scenarioId: TrailScenarioId, d_m: number): number {
  const sections = getBermSections_m(scenarioId);
  for (let i = 0; i < sections.length; i++) {
    const start_m = sections[i]![0];
    const end_m = sections[i]![1];
    if (d_m > start_m && d_m < end_m) {
      const peakG = scenarioId === 'bermsGOuts' ? BERMS_CORNER_G : MIXED_BERM_CORNER_G;
      const s = Math.sin((Math.PI * (d_m - start_m)) / (end_m - start_m));
      return Math.acos(1 / (1 + peakG)) * s * s;
    }
  }
  return 0;
}

const BIG_DROP_LIP_M = 5.0;
const BIG_DROP_HEIGHT_M = 1.35;
/** Length of the cosine face between a drop's lip and its landing [m]. */
const DROP_FACE_M = 0.1;

// Sloped Drop course layout [m] [CALIBRATED ESTIMATE]. The deck steps down onto a shelf, which runs
// into a straight landing slope that eases to flat. In all 2.0 m, the tallest Live Drop, so that
// riding clean over the slope is no harder on the bike than a drop already covered.
const SLOPED_DROP_LIP_M = 5.0;
const SLOPED_DROP_HEIGHT_M = 1.0;
const LANDING_START_M = 7.0;
const LANDING_SLOPE = 0.25;
const LANDING_STRAIGHT_M = 3.0;
const LANDING_RUNOUT_M = 2.0;
const LANDING_RUNOUT_START_M = LANDING_START_M + LANDING_STRAIGHT_M;
const LANDING_END_M = LANDING_RUNOUT_START_M + LANDING_RUNOUT_M;

/** Height of the Sloped Drop's shelf and landing slope above the run-out [m]. */
function landingSlopeHeight_m(d_m: number): number {
  if (d_m >= LANDING_END_M) return 0;
  if (d_m >= LANDING_RUNOUT_START_M) {
    return (LANDING_SLOPE * (LANDING_END_M - d_m) ** 2) / (2 * LANDING_RUNOUT_M);
  }
  return LANDING_SLOPE * (LANDING_RUNOUT_M / 2 + LANDING_RUNOUT_START_M - Math.max(d_m, LANDING_START_M));
}

/** Rocks of the Rock Garden: centre, height and half length [m] [CALIBRATED ESTIMATE]. */
const ROCKS: readonly (readonly [centre_m: number, height_m: number, halfLength_m: number])[] = [
  [4.5, 0.045, 0.16],
  [5.05, 0.06, 0.2],
  [5.75, 0.04, 0.12],
  [6.35, 0.075, 0.24],
  [7.2, 0.05, 0.15],
  [7.65, 0.065, 0.18],
  [8.5, 0.09, 0.28],
  [9.35, 0.045, 0.14],
  [9.85, 0.07, 0.2],
  [10.7, 0.055, 0.17],
  [11.2, 0.085, 0.26],
  [12.15, 0.05, 0.14],
  [12.6, 0.06, 0.18],
  [13.45, 0.095, 0.3],
  [14.4, 0.055, 0.16],
  [14.95, 0.075, 0.22],
  [15.85, 0.045, 0.13],
  [16.3, 0.08, 0.25],
  [17.25, 0.06, 0.17],
  [17.8, 0.05, 0.15],
];
const ROCKS_START_M = 4.3;
const ROCKS_END_M = 18.0;

/** Half an ellipse per rock: steep at the foot, rounded on top. */
function rockHeight_m(d_m: number): number {
  let z_m = 0;
  for (const [centre_m, height_m, halfLength_m] of ROCKS) {
    const x = (d_m - centre_m) / halfLength_m;
    if (x > -1 && x < 1) z_m = Math.max(z_m, height_m * Math.sqrt(1 - x * x));
  }
  return z_m;
}

interface Tabletop {
  readonly start_m: number;
  /** Length of the kicker, which curves up from flat to the slope of its lip [m]. */
  readonly kicker_m: number;
  readonly lipSlope: number;
  readonly table_m: number;
  /** Length of the landing, steepest at the edge of the table and easing to flat [m]. */
  readonly landing_m: number;
}

// Each table is a little shorter than the flight off its lip at 7.5 m/s [CALIBRATED ESTIMATE]. That
// flight is roughly half a rigid body's: the rider model does not pump, so the legs soak up the lift
const TABLETOPS: readonly Tabletop[] = [
  { start_m: 6.0, kicker_m: 3.4, lipSlope: 0.36, table_m: 1.2, landing_m: 3.8 },
  { start_m: 20.0, kicker_m: 3.4, lipSlope: 0.4, table_m: 1.5, landing_m: 4.2 },
  { start_m: 35.0, kicker_m: 3.4, lipSlope: 0.44, table_m: 1.8, landing_m: 4.6 },
];
const JUMP_LINE_END_M = 44.8;
/** Flat behind each landing in which the suspension should recover: up to the next kicker at the first jump [m]. */
const JUMP_RECOVERY_M = 5.6;

function tabletopHeight_m(d_m: number, jump: Tabletop): number {
  const height_m = 0.5 * jump.lipSlope * jump.kicker_m;
  const x = d_m - jump.start_m;
  if (x <= 0) return 0;
  if (x < jump.kicker_m) return height_m * (x / jump.kicker_m) ** 2;
  const past_m = x - jump.kicker_m - jump.table_m;
  if (past_m <= 0) return height_m;
  return past_m < jump.landing_m ? height_m * (1 - past_m / jump.landing_m) ** 2 : 0;
}

function getDropLip_m(scenarioId: TrailScenarioId): number {
  if (scenarioId === 'mixedEnduro') return MIXED_DROP_M;
  return scenarioId === 'slopedDrop' ? SLOPED_DROP_LIP_M : BIG_DROP_LIP_M;
}

/** Deck a course is built on [m]: flat up to the lip of its drop, if it has one, then 0. */
function deckElevation_m(scenarioId: TrailScenarioId, d_m: number): number {
  const lip_m = getDropLip_m(scenarioId);
  const height_m = getDeckHeight_m(scenarioId);
  if (d_m <= lip_m) return height_m;
  if (d_m >= lip_m + DROP_FACE_M) return 0;
  return 0.5 * height_m * (1.0 + Math.cos((Math.PI * (d_m - lip_m)) / DROP_FACE_M));
}

/** Exact slope of deckElevation_m. */
function deckSlope(scenarioId: TrailScenarioId, d_m: number): number {
  const past_m = d_m - getDropLip_m(scenarioId);
  if (past_m <= 0 || past_m >= DROP_FACE_M) return 0;
  const k = Math.PI / DROP_FACE_M;
  return -0.5 * getDeckHeight_m(scenarioId) * k * Math.sin(k * past_m);
}

function getDeckHeight_m(scenarioId: TrailScenarioId): number {
  if (scenarioId === 'mixedEnduro') return MIXED_DROP_HEIGHT_M;
  if (scenarioId === 'slopedDrop') return SLOPED_DROP_HEIGHT_M;
  return scenarioId === 'bigDrop' ? BIG_DROP_HEIGHT_M : 0;
}

/** Height of the bumps, rollers, edges, rocks, jumps and landing slopes above the deck [m]. */
function obstacleHeight_m(scenarioId: TrailScenarioId, d_m: number): number {
  switch (scenarioId) {
    case 'brakingBumps': {
      if (d_m <= BRAKING_START_M || d_m >= BRAKING_END_M) {
        return 0;
      }
      const phase = ((d_m - BRAKING_START_M) / BRAKING_WAVELENGTH_M) * Math.PI;
      return BRAKING_HEIGHT_M * Math.abs(Math.sin(phase));
    }

    case 'squareEdgeHits': {
      return (
        squareEdgeBump(d_m, SQUARE_EDGE_HITS[0]!) +
        squareEdgeBump(d_m, SQUARE_EDGE_HITS[1]!) +
        squareEdgeBump(d_m, SQUARE_EDGE_HITS[2]!)
      );
    }

    case 'bigDrop':
      return 0;

    case 'bermsGOuts': {
      if (d_m <= 0) return 0;
      // Smooth long-wavelength rollers (H = 0.25 m, zero slope at d = 0)
      return 0.125 * (1.0 - Math.cos((2.0 * Math.PI * d_m) / BERMS_WAVELENGTH_M));
    }

    case 'mixedEnduro': {
      let z = 0;
      if (d_m > MIXED_CHATTER_START_M && d_m < MIXED_CHATTER_END_M) {
        const env = smoothWindow(d_m, MIXED_CHATTER_START_M, MIXED_CHATTER_END_M, 0.9);
        z += 0.04 * env * Math.abs(Math.sin((Math.PI * (d_m - MIXED_CHATTER_START_M)) / 0.55));
      }
      z += 0.18 * mixedBermEnvelope(d_m);
      return (
        z +
        squareEdgeBump(d_m, MIXED_ROOT_HITS[0]!) +
        squareEdgeBump(d_m, MIXED_ROOT_HITS[1]!) +
        squareEdgeBump(d_m, MIXED_ROOT_HITS[2]!)
      );
    }

    case 'rockGarden':
      return rockHeight_m(d_m);

    case 'slopedDrop':
      return landingSlopeHeight_m(d_m);

    case 'jumpLine': {
      let z = 0;
      for (const jump of TABLETOPS) z += tabletopHeight_m(d_m, jump);
      return z;
    }
  }
}

/**
 * Ground elevation [m] (+Z upward) at distance d_m, before a wheel rolls over it.
 */
export function evaluateRawTerrainElevation_m(
  scenarioId: TrailScenarioId,
  d_m: number,
): number {
  return deckElevation_m(scenarioId, d_m) + obstacleHeight_m(scenarioId, d_m);
}

/** Braking envelope over the Braking Bumps, 0 to 1. */
function brakingEnvelope(d_m: number): number {
  return smoothWindow(d_m, BRAKING_START_M, BRAKING_END_M, 0.5);
}

/**
 * Deceleration the rider asks of the brakes with the front wheel at d_m [g]. The full-bike solver
 * turns it into forces at the contact patches (#91).
 */
export function evaluateBrakingDecel_g(scenarioId: TrailScenarioId, d_m: number): number {
  return scenarioId === 'brakingBumps' ? BRAKING_DECEL_G * brakingEnvelope(d_m) : 0;
}

/**
 * Evaluate external vertical G-load channel g_ext(t) [dimensionless g]. It acts on the whole bike, so
 * both ends take it at the same instant, with no wheelbase delay (#161, DEC-09).
 * Its braking part serves the single-end model only, which has no pitch or frame geometry.
 */
export function evaluateExternalG(
  scenarioId: TrailScenarioId,
  t_s: number,
  riderSpeed_mps: number,
  end: SuspensionEnd,
): number {
  switch (scenarioId) {
    case 'brakingBumps': {
      const d_m = riderSpeed_mps * t_s;
      const peakG = end === 'front' ? 0.25 : -0.15;
      return peakG * brakingEnvelope(d_m);
    }

    case 'bermsGOuts': {
      // Twin +1.35 g sustained cornering pulses, half-sine over each corner
      const d_m = riderSpeed_mps * t_s;
      for (const [start_m, end_m] of BERMS_CORNERS_M) {
        if (d_m > start_m && d_m < end_m) {
          return BERMS_CORNER_G * Math.sin((Math.PI * (d_m - start_m)) / (end_m - start_m));
        }
      }
      return 0;
    }

    case 'mixedEnduro': {
      // +1.2 g cornering pulse tied to the berm's position on the course
      return MIXED_BERM_CORNER_G * mixedBermEnvelope(riderSpeed_mps * t_s);
    }

    case 'squareEdgeHits':
    case 'bigDrop':
    case 'rockGarden':
    case 'slopedDrop':
    case 'jumpLine':
      return 0;
  }
}

/**
 * Active rapid-hit windows W_hit [s] used to compute the Packing Indicator I_pack (§2.8).
 */
export function getScenarioHitWindows(
  scenarioId: TrailScenarioId,
  riderSpeed_mps: number,
): readonly (readonly [number, number])[] {
  const v = Math.max(0.1, riderSpeed_mps);
  switch (scenarioId) {
    case 'brakingBumps':
      return [[BRAKING_START_M / v, BRAKING_END_M / v]];
    case 'squareEdgeHits':
      return [[4.8 / v, 16.5 / v]];
    case 'bigDrop': {
      const tDrop = 5.0 / v;
      return [[tDrop, tDrop + 2.5]];
    }
    case 'bermsGOuts':
      return BERMS_CORNERS_M.map(([start_m, end_m]) => [start_m / v, end_m / v] as const);
    case 'mixedEnduro':
      return [
        [MIXED_CHATTER_START_M / v, MIXED_CHATTER_END_M / v],
        [MIXED_ROOTS_START_M / v, MIXED_ROOTS_END_M / v],
      ];
    case 'rockGarden':
      return [[ROCKS_START_M / v, ROCKS_END_M / v]];
    case 'slopedDrop':
      return [[SLOPED_DROP_LIP_M / v, SLOPED_DROP_LIP_M / v + 2.5]];
    case 'jumpLine':
      // The flat behind each landing. In the air the suspension tops out, which is not packing
      return TABLETOPS.map(({ start_m, kicker_m, table_m, landing_m }) => {
        const end_m = start_m + kicker_m + table_m + landing_m;
        return [end_m / v, (end_m + JUMP_RECOVERY_M) / v] as const;
      });
  }
}

/** Distance after the last obstacle [m]; the berm rollers repeat instead. */
const COURSE_LENGTH_M: Readonly<Record<TrailScenarioId, number>> = {
  brakingBumps: BRAKING_END_M + 1,
  squareEdgeHits: 17,
  bigDrop: 0,
  bermsGOuts: 2 * BERMS_WAVELENGTH_M,
  mixedEnduro: MIXED_DROP_M,
  rockGarden: ROCKS_END_M + 1,
  slopedDrop: LANDING_END_M + 1,
  jumpLine: JUMP_LINE_END_M + 1,
};

/** Axle paths built so far: one per wheel radius, so a list of two is quicker to search than a Map. */
const axlePaths: Record<TrailScenarioId, { readonly radius_m: number; readonly path: AxlePath }[]> = {
  brakingBumps: [],
  squareEdgeHits: [],
  bigDrop: [],
  bermsGOuts: [],
  mixedEnduro: [],
  rockGarden: [],
  slopedDrop: [],
  jumpLine: [],
};

function getAxlePath(scenarioId: TrailScenarioId, radius_m: number): AxlePath {
  const built = axlePaths[scenarioId];
  for (let i = 0; i < built.length; i++) {
    const entry = built[i]!;
    if (entry.radius_m === radius_m) return entry.path;
  }
  const path = buildAxlePath(
    (d_m) => obstacleHeight_m(scenarioId, d_m),
    COURSE_LENGTH_M[scenarioId],
    radius_m,
  );
  built.push({ radius_m, path });
  return path;
}

/**
 * Terrain as the wheel at this end feels it (§2.3): the path a rigid wheel of its radius follows
 * over the obstacles, and the exact time derivative of that path. Drops are left out of the rolling:
 * even at 2 m/s the wheel falls away less sharply than its own radius, so it is airborne at the lip
 * and never touches the rounded corner.
 */
export function sampleTerrainInto(
  scenarioId: TrailScenarioId,
  t_s: number,
  riderSpeed_mps: number,
  end: SuspensionEnd,
  wheelSetup: WheelSetupId,
  out: { elevation_m: number; velocity_mps: number; externalG: number },
): void {
  const chassis = WHEEL_SETUP_CHASSIS_PROFILES[wheelSetup];
  const radius_m = end === 'front' ? chassis.frontWheelRadius_m : chassis.rearWheelRadius_m;
  const d_m = riderSpeed_mps * t_s;
  let path_d_m = d_m;
  if (scenarioId === 'bermsGOuts' && d_m > BERMS_WAVELENGTH_M) {
    // Later rollers read the stored second one, whose neighbours are rollers on both sides
    path_d_m = BERMS_WAVELENGTH_M + (d_m % BERMS_WAVELENGTH_M);
  }
  readAxlePathInto(getAxlePath(scenarioId, radius_m), path_d_m, riderSpeed_mps, out);
  out.elevation_m += deckElevation_m(scenarioId, d_m);
  out.velocity_mps += riderSpeed_mps * deckSlope(scenarioId, d_m);
  out.externalG = evaluateExternalG(scenarioId, t_s, riderSpeed_mps, end);
}

/** Pure functional terrain sampler returning an immutable TerrainSample. */
export function sampleTerrain(
  scenarioId: TrailScenarioId,
  t_s: number,
  riderSpeed_mps: number,
  end: SuspensionEnd,
  wheelSetup: WheelSetupId = '29er',
): TerrainSample {
  const out = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
  sampleTerrainInto(scenarioId, t_s, riderSpeed_mps, end, wheelSetup, out);
  return out;
}
