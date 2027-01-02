/**
 * 5 Deterministic Trail Scenarios z_r(d) + External G-Load g_ext(t) (M2-05)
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
const BERMS_CORNER_G = 1.35;

// Mixed Enduro course layout [m], equal to the §2.3 segment times at 7.5 m/s [CALIBRATED ESTIMATE]
const MIXED_CHATTER_START_M = 7.5; // 1.0 s
const MIXED_CHATTER_END_M = 26.25; // 3.5 s
const MIXED_BERM_START_M = 30.0; // 4.0 s
const MIXED_BERM_END_M = 43.5; // 5.8 s
const MIXED_ROOTS_START_M = 47.25; // 6.3 s
const MIXED_ROOTS_END_M = 63.75; // 8.5 s
const MIXED_DROP_M = 67.5; // 9.0 s
const MIXED_DROP_HEIGHT_M = 1.2;

/** Half-sine envelope over the Mixed Enduro berm, shared by its roller and its cornering load. */
function mixedBermEnvelope(d_m: number): number {
  if (d_m <= MIXED_BERM_START_M || d_m >= MIXED_BERM_END_M) return 0;
  return Math.sin((Math.PI * (d_m - MIXED_BERM_START_M)) / (MIXED_BERM_END_M - MIXED_BERM_START_M));
}

const BIG_DROP_LIP_M = 5.0;
const BIG_DROP_HEIGHT_M = 1.35;
/** Length of the cosine face between a drop's lip and its landing [m]. */
const DROP_FACE_M = 0.1;

/** Deck a course is built on [m]: flat up to the lip of its drop, if it has one, then 0. */
function deckElevation_m(scenarioId: TrailScenarioId, d_m: number): number {
  const lip_m = scenarioId === 'mixedEnduro' ? MIXED_DROP_M : BIG_DROP_LIP_M;
  const height_m = getDeckHeight_m(scenarioId);
  if (d_m <= lip_m) return height_m;
  if (d_m >= lip_m + DROP_FACE_M) return 0;
  return 0.5 * height_m * (1.0 + Math.cos((Math.PI * (d_m - lip_m)) / DROP_FACE_M));
}

/** Exact slope of deckElevation_m. */
function deckSlope(scenarioId: TrailScenarioId, d_m: number): number {
  const past_m = d_m - (scenarioId === 'mixedEnduro' ? MIXED_DROP_M : BIG_DROP_LIP_M);
  if (past_m <= 0 || past_m >= DROP_FACE_M) return 0;
  const k = Math.PI / DROP_FACE_M;
  return -0.5 * getDeckHeight_m(scenarioId) * k * Math.sin(k * past_m);
}

function getDeckHeight_m(scenarioId: TrailScenarioId): number {
  if (scenarioId === 'mixedEnduro') return MIXED_DROP_HEIGHT_M;
  return scenarioId === 'bigDrop' ? BIG_DROP_HEIGHT_M : 0;
}

/** Height of the bumps, rollers and edges above the deck [m]. */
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
      return 1.2 * mixedBermEnvelope(riderSpeed_mps * t_s);
    }

    case 'squareEdgeHits':
    case 'bigDrop':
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
  }
}

/** Distance after the last obstacle [m]; the berm rollers repeat instead. */
const COURSE_LENGTH_M: Readonly<Record<TrailScenarioId, number>> = {
  brakingBumps: BRAKING_END_M + 1,
  squareEdgeHits: 17,
  bigDrop: 0,
  bermsGOuts: 2 * BERMS_WAVELENGTH_M,
  mixedEnduro: MIXED_DROP_M,
};

/** Axle paths built so far: one per wheel radius, so a list of two is quicker to search than a Map. */
const axlePaths: Record<TrailScenarioId, { readonly radius_m: number; readonly path: AxlePath }[]> = {
  brakingBumps: [],
  squareEdgeHits: [],
  bigDrop: [],
  bermsGOuts: [],
  mixedEnduro: [],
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
