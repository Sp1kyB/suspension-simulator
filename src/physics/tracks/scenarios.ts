/**
 * 5 Deterministic Trail Scenarios z_r(d) + External G-Load g_ext(t) (M2-05)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.3 & §2.9 (Table A per-setup L_patch,r)
 */

import type {
  SuspensionEnd,
  TerrainSample,
  TrailScenarioId,
  WheelSetupId,
} from '../../types/contracts';
import { WHEEL_SETUP_CHASSIS_PROFILES, getContactPatchLength_m } from '../constants/oemSpecs';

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

/** Rise width of a square edge as a fraction of the rigid-wheel roll-over length [CALIBRATED ESTIMATE] */
export const SQUARE_EDGE_ROLLOVER_FRACTION = 0.75;
/** Distance from edge to trailing ramp, in rise widths [CALIBRATED ESTIMATE] */
export const SQUARE_EDGE_CREST_WIDTHS = 1.5;
/** Length of the trailing cosine ramp behind a square edge [m]. */
const SQUARE_EDGE_TAIL_M = 0.8;
/** 29" rolling radius [m]; the course is shared by both ends and both wheel setups. */
const ROLLOVER_WHEEL_RADIUS_M = WHEEL_SETUP_CHASSIS_PROFILES['29er'].frontWheelRadius_m;

/**
 * Rise width [m] of the axle path over a square edge. A rigid wheel touches an edge of height h at
 * sqrt(2 * R * h) before its axle is above it, so taller edges are climbed over a longer distance.
 */
export function squareEdgeRiseWidth_m(height_m: number): number {
  return SQUARE_EDGE_ROLLOVER_FRACTION * Math.sqrt(2 * ROLLOVER_WHEEL_RADIUS_M * height_m);
}

interface SquareEdge {
  readonly onset_m: number;
  readonly height_m: number;
  readonly riseWidth_m: number;
}

function squareEdge(onset_m: number, height_m: number): SquareEdge {
  return { onset_m, height_m, riseWidth_m: squareEdgeRiseWidth_m(height_m) };
}

const SQUARE_EDGE_HITS = [squareEdge(5.0, 0.055), squareEdge(9.5, 0.085), squareEdge(14.5, 0.115)];
const MIXED_ROOT_HITS = [squareEdge(48.0, 0.055), squareEdge(53.25, 0.08), squareEdge(58.5, 0.105)];

/** Asymmetric square-edge bump: wheel-radius-filtered logistic rise + cosine trailing ramp down. */
function squareEdgeBump(d: number, edge: SquareEdge): number {
  const { onset_m, height_m, riseWidth_m } = edge;
  const tailLength_m = SQUARE_EDGE_TAIL_M;
  const crestEnd = onset_m + SQUARE_EDGE_CREST_WIDTHS * riseWidth_m;
  if (d >= crestEnd + tailLength_m) {
    return 0;
  }
  // Logistic rise centred on the edge
  const x = (4.0 / riseWidth_m) * (d - onset_m);
  // More than 45 logistic widths before the edge the rise is < 3e-20: skip the exponential
  if (x < -45) {
    return 0;
  }
  const zRise = 1.0 / (1.0 + Math.exp(-x));
  if (d <= crestEnd) {
    return height_m * zRise;
  }
  const u = (d - crestEnd) / tailLength_m;
  const zFall = 0.5 * (1.0 + Math.cos(Math.PI * u));
  return height_m * zRise * zFall;
}

/** 18 rectified half-sine washboard bumps (lambda = 0.55 m, H = 0.042 m). */
const BRAKING_START_M = 4.0;
const BRAKING_WAVELENGTH_M = 0.55;
const BRAKING_BUMP_COUNT = 18;
const BRAKING_END_M = BRAKING_START_M + BRAKING_BUMP_COUNT * BRAKING_WAVELENGTH_M; // 13.9 m
const BRAKING_HEIGHT_M = 0.042;

/** Drop-off profile: 1 up to the lip, 0 beyond a 0.1 m long cosine face. */
function dropFace(d: number, lip_m: number): number {
  if (d <= lip_m) return 1;
  if (d >= lip_m + 0.1) return 0;
  return 0.5 * (1.0 + Math.cos((Math.PI * (d - lip_m)) / 0.1));
}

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

/**
 * Unfiltered raw terrain elevation z_raw(d) [m] (+Z upward) for a given scenario.
 * Distance d is in meters (d = riderSpeed_mps * t_s).
 */
export function evaluateRawTerrainElevation_m(
  scenarioId: TrailScenarioId,
  d_m: number,
): number {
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

    case 'bigDrop': {
      return 1.35 * dropFace(d_m, 5.0);
    }

    case 'bermsGOuts': {
      if (d_m <= 0) return 0;
      // Smooth long-wavelength rollers (lambda = 8.0 m, H = 0.25 m, zero slope at d = 0)
      return 0.125 * (1.0 - Math.cos((2.0 * Math.PI * d_m) / 8.0));
    }

    case 'mixedEnduro': {
      // Flat deck raised by the drop height, so no ramp is needed before the lip
      if (d_m >= MIXED_DROP_M) {
        return MIXED_DROP_HEIGHT_M * dropFace(d_m, MIXED_DROP_M);
      }
      let z = MIXED_DROP_HEIGHT_M;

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
 * Evaluate external vertical G-load channel g_ext(t) [dimensionless g].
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
      return peakG * smoothWindow(d_m, BRAKING_START_M, BRAKING_END_M, 0.5);
    }

    case 'bermsGOuts': {
      // Twin +1.35 g sustained cornering pulses (duration 1.4 s each, half-sine bell envelope)
      let g = 0;
      if (t_s > 1.2 && t_s < 2.6) {
        g += 1.35 * Math.sin((Math.PI * (t_s - 1.2)) / 1.4);
      }
      if (t_s > 4.4 && t_s < 5.8) {
        g += 1.35 * Math.sin((Math.PI * (t_s - 4.4)) / 1.4);
      }
      return g;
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
      return [
        [1.2, 2.6],
        [4.4, 5.8],
      ];
    case 'mixedEnduro':
      return [
        [MIXED_CHATTER_START_M / v, MIXED_CHATTER_END_M / v],
        [MIXED_ROOTS_START_M / v, MIXED_ROOTS_END_M / v],
      ];
  }
}

/**
 * 5-point Simpson contact-patch envelope filter (§2.3) producing finite physical roll-over
 * elevation and exact filtered vertical terrain velocity dz_r/dt = v_rider * (z(d+L/2) - z(d-L/2)) / L.
 */
export function sampleTerrainInto(
  scenarioId: TrailScenarioId,
  t_s: number,
  riderSpeed_mps: number,
  end: SuspensionEnd,
  wheelSetup: WheelSetupId,
  out: { elevation_m: number; velocity_mps: number; externalG: number },
): void {
  const d_m = riderSpeed_mps * t_s;
  const patch_m = getContactPatchLength_m(end, wheelSetup);
  const half = 0.5 * patch_m;
  const quarter = 0.25 * patch_m;

  const z0 = evaluateRawTerrainElevation_m(scenarioId, d_m - half);
  const z1 = evaluateRawTerrainElevation_m(scenarioId, d_m - quarter);
  const z2 = evaluateRawTerrainElevation_m(scenarioId, d_m);
  const z3 = evaluateRawTerrainElevation_m(scenarioId, d_m + quarter);
  const z4 = evaluateRawTerrainElevation_m(scenarioId, d_m + half);

  // Composite Simpson average over [d - L_patch/2, d + L_patch/2]
  out.elevation_m = (z0 + 4 * z1 + 2 * z2 + 4 * z3 + z4) / 12;
  // Exact derivative of moving boxcar filter: v_r * (z_raw(d + L/2) - z_raw(d - L/2)) / L_patch
  out.velocity_mps = (riderSpeed_mps * (z4 - z0)) / patch_m;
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
