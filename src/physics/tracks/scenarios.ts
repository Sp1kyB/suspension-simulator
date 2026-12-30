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
import { getContactPatchLength_m } from '../constants/oemSpecs';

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

/** Asymmetric steep-onset square-edge bump: logistic rise + smooth cosine trailing ramp down. */
function squareEdgeBump(
  d: number,
  onset_m: number,
  height_m: number,
  riseWidth_m = 0.045,
  tailLength_m = 0.8,
): number {
  // Logistic rise centered slightly after onset for finite steep edge
  const k = 4.0 / riseWidth_m;
  const zRise = 1.0 / (1.0 + Math.exp(-k * (d - onset_m)));
  // Trailing decay starts shortly after the crest
  const crestEnd = onset_m + 0.14;
  if (d <= crestEnd) {
    return height_m * zRise;
  }
  const u = (d - crestEnd) / tailLength_m;
  if (u >= 1.0) {
    return 0;
  }
  const zFall = 0.5 * (1.0 + Math.cos(Math.PI * u));
  return height_m * zRise * zFall;
}

/** 18 rectified half-sine washboard bumps (lambda = 0.55 m, H = 0.042 m). */
const BRAKING_START_M = 4.0;
const BRAKING_WAVELENGTH_M = 0.55;
const BRAKING_BUMP_COUNT = 18;
const BRAKING_END_M = BRAKING_START_M + BRAKING_BUMP_COUNT * BRAKING_WAVELENGTH_M; // 13.9 m
const BRAKING_HEIGHT_M = 0.042;

/**
 * Unfiltered raw terrain elevation z_raw(d) [m] (+Z upward) for a given scenario.
 * Distance d is in meters (d = riderSpeed_mps * t_s).
 */
export function evaluateRawTerrainElevation_m(
  scenarioId: TrailScenarioId,
  d_m: number,
  riderSpeed_mps: number,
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
        squareEdgeBump(d_m, 5.0, 0.055, 0.045, 0.8) +
        squareEdgeBump(d_m, 9.5, 0.085, 0.045, 0.8) +
        squareEdgeBump(d_m, 14.5, 0.115, 0.045, 0.8)
      );
    }

    case 'bigDrop': {
      if (d_m <= 5.0) return 1.35;
      if (d_m >= 5.1) return 0.0;
      const u = (d_m - 5.0) / 0.1;
      return 1.35 * 0.5 * (1.0 + Math.cos(Math.PI * u));
    }

    case 'bermsGOuts': {
      if (d_m <= 0) return 0;
      // Smooth long-wavelength rollers (lambda = 8.0 m, H = 0.25 m, zero slope at d = 0)
      return 0.125 * (1.0 - Math.cos((2.0 * Math.PI * d_m) / 8.0));
    }

    case 'mixedEnduro': {
      // Scale distance features relative to reference speed (7.5 m/s) so segment timing matches §2.3
      const t = riderSpeed_mps > 0 ? d_m / riderSpeed_mps : 0;
      let z = 0;

      // 1.0-3.5 s: High-speed chatter washboard (lambda = 0.55 m, H = 0.040 m)
      if (t > 1.0 && t < 3.5) {
        const dChatter = (t - 1.0) * 7.5;
        const env = smoothWindow(t, 1.0, 3.5, 0.12);
        z += 0.040 * env * Math.abs(Math.sin((Math.PI * dChatter) / 0.55));
      }

      // 4.0-5.8 s: Gentle roller paired with sustained +1.2 g berm pulse
      if (t > 4.0 && t < 5.8) {
        const u = (t - 4.0) / 1.8;
        z += 0.18 * Math.sin(Math.PI * u);
      }

      // 6.3-8.5 s: Square-edge root garden (3 steep-onset hits: 55, 80, 105 mm)
      const dRef = t * 7.5;
      z +=
        squareEdgeBump(dRef, 6.4 * 7.5, 0.055, 0.045, 0.8) +
        squareEdgeBump(dRef, 7.1 * 7.5, 0.080, 0.045, 0.8) +
        squareEdgeBump(dRef, 7.8 * 7.5, 0.105, 0.045, 0.8);

      // 8.3-9.0 s: Smooth takeoff ramp up to 1.20 m deck, sharp drop at t = 9.0 s -> flat recovery 9.0-12.0 s
      if (t > 8.3 && t <= 8.98) {
        const u = (t - 8.3) / 0.68;
        z += 1.20 * smoothstep01(u);
      } else if (t > 8.98 && t < 9.02) {
        const u = (t - 8.98) / 0.04;
        z += 1.20 * 0.5 * (1.0 + Math.cos(Math.PI * u));
      }

      return z;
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
      // Sustained +1.2 g berm cornering pulse across [4.0, 5.8] s
      if (t_s > 4.0 && t_s < 5.8) {
        return 1.2 * Math.sin((Math.PI * (t_s - 4.0)) / 1.8);
      }
      return 0;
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
        [1.0, 3.5],
        [6.3, 8.5],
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

  const z0 = evaluateRawTerrainElevation_m(scenarioId, d_m - half, riderSpeed_mps);
  const z1 = evaluateRawTerrainElevation_m(scenarioId, d_m - quarter, riderSpeed_mps);
  const z2 = evaluateRawTerrainElevation_m(scenarioId, d_m, riderSpeed_mps);
  const z3 = evaluateRawTerrainElevation_m(scenarioId, d_m + quarter, riderSpeed_mps);
  const z4 = evaluateRawTerrainElevation_m(scenarioId, d_m + half, riderSpeed_mps);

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
