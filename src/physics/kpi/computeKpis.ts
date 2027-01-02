/**
 * Hysteresis-Debounced Diagnostic KPI Calculator (M2-05)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.8
 */

import type { RunKpiSummary, StaticSagResult, TelemetrySlab } from '../../types/contracts';

const BOTTOM_OUT_ARM_FRACTION = 0.90;
const BOTTOM_OUT_TRIGGER_FRACTION = 0.98;
const AIRBORNE_TYRE_FORCE_THRESHOLD_N = 1e-3;

/** Stroke and tyre-force extremes and airborne time accumulated over every integration step (#166). */
export interface RunExtremes {
  readonly peakStroke_m: number;
  readonly peakTyreForce_N: number;
  readonly bottomOutCount: number;
  readonly airborneTime_s: number;
}

/** Sprung-mass acceleration statistics accumulated over every integration step [g]. */
export interface ChassisAccelerationStats {
  readonly peakAbsG: number;
  readonly rmsG: number;
  readonly extremes?: RunExtremes;
}

/** Counts bottom-outs with hysteresis: one at >= 98% of stroke, re-armed below 90%. */
class BottomOutCounter {
  public count = 0;
  private armed = true;

  public record(stroke_m: number, maxStroke_m: number): void {
    if (this.armed && stroke_m >= BOTTOM_OUT_TRIGGER_FRACTION * maxStroke_m) {
      this.count += 1;
      this.armed = false;
    } else if (!this.armed && stroke_m < BOTTOM_OUT_ARM_FRACTION * maxStroke_m) {
      this.armed = true;
    }
  }

  public reset(): void {
    this.count = 0;
    this.armed = true;
  }
}

/** Zero-allocation tracker a solver feeds at every substep. */
export class RunExtremesTracker {
  private peakStroke_m = -Infinity;
  private peakTyreForce_N = 0;
  private airborneTime_s = 0;
  /** Time of the last step if the tyre was off the ground then, NaN if it was not */
  private airborneSince_s = Number.NaN;
  private readonly bottomOuts = new BottomOutCounter();

  public reset(): void {
    this.peakStroke_m = -Infinity;
    this.peakTyreForce_N = 0;
    this.airborneTime_s = 0;
    this.airborneSince_s = Number.NaN;
    this.bottomOuts.reset();
  }

  public record(t_s: number, stroke_m: number, tyreForce_N: number, maxStroke_m: number): void {
    if (stroke_m > this.peakStroke_m) this.peakStroke_m = stroke_m;
    if (tyreForce_N > this.peakTyreForce_N) this.peakTyreForce_N = tyreForce_N;
    if (!Number.isNaN(this.airborneSince_s)) this.airborneTime_s += t_s - this.airborneSince_s;
    this.airborneSince_s = tyreForce_N <= AIRBORNE_TYRE_FORCE_THRESHOLD_N ? t_s : Number.NaN;
    this.bottomOuts.record(stroke_m, maxStroke_m);
  }

  public snapshot(): RunExtremes {
    return {
      peakStroke_m: this.peakStroke_m,
      peakTyreForce_N: this.peakTyreForce_N,
      bottomOutCount: this.bottomOuts.count,
      airborneTime_s: this.airborneTime_s,
    };
  }
}

function isInHitWindows(
  t_s: number,
  hitWindows_s: readonly (readonly [number, number])[],
): boolean {
  for (let i = 0; i < hitWindows_s.length; i++) {
    const win = hitWindows_s[i]!;
    if (t_s >= win[0] && t_s <= win[1]) {
      return true;
    }
  }
  return false;
}

/**
 * Compute all diagnostic run KPIs from a pre-computed SoA TelemetrySlab (§2.8):
 *  - Static sag (% & mm)
 *  - Peak travel used (% & mm)
 *  - Hysteresis-debounced bottom-out count (>= 98% triggers, < 90% re-arms)
 *  - Packing indicator (% stroke deeper than static sag across active rapid-hit windows)
 *  - Peak & RMS chassis acceleration (g)
 *  - Peak tyre contact force (N) & total airborne time (s)
 *
 * Pass `accStats` from the solver for any simulated run: the slab is decimated and misses short
 * spikes of acceleration, stroke and tyre force, short hops and whole bottom-outs (#166). Without it,
 * those KPIs fall back to the slab samples.
 */
export function computeRunKpis(
  slab: TelemetrySlab,
  staticSag: StaticSagResult,
  maxStroke_m: number,
  hitWindows_s: readonly (readonly [number, number])[] = [],
  accStats?: ChassisAccelerationStats,
): RunKpiSummary {
  const n = slab.sampleCount;
  if (n === 0 || maxStroke_m <= 0) {
    return {
      staticSagPct: staticSag.staticSagPct,
      staticSag_mm: staticSag.staticSag_m * 1000,
      peakTravelPct: 0,
      peakTravel_mm: 0,
      bottomOutCount: 0,
      packingDriftPct: 0,
      peakChassisAccG: accStats?.peakAbsG ?? 0,
      rmsChassisAccG: accStats?.rmsG ?? 0,
      peakTyreForce_N: 0,
      airborneTime_s: 0,
    };
  }

  const timeArr = slab.time_s;
  const strokeArr = slab.stroke_m;
  const accArr = slab.sprungAccG;
  const tyreArr = slab.tyreForce_N;

  const hasWindows = hitWindows_s.length > 0;
  const dt_s = slab.sampleRate_Hz > 0 ? 1 / slab.sampleRate_Hz : slab.duration_s / Math.max(1, n - 1);

  let peakStroke_m = -Infinity;
  const bottomOuts = new BottomOutCounter();

  let packSumPct = 0;
  let packCount = 0;
  let fullRunPackSumPct = 0;

  let peakAbsAccG = 0;
  let sumSqAccG = 0;
  let peakTyreForce_N = 0;
  let airborneSamples = 0;

  for (let i = 0; i < n; i++) {
    const t_s = timeArr[i]!;
    const s_m = strokeArr[i]!;
    const accG = accArr[i]!;
    const fTyre = tyreArr[i]!;

    if (s_m > peakStroke_m) {
      peakStroke_m = s_m;
    }

    bottomOuts.record(s_m, maxStroke_m);

    const offsetPct = ((s_m - staticSag.staticSag_m) / maxStroke_m) * 100;
    fullRunPackSumPct += offsetPct;
    if (hasWindows && isInHitWindows(t_s, hitWindows_s)) {
      packSumPct += offsetPct;
      packCount += 1;
    }

    const absAcc = Math.abs(accG);
    if (absAcc > peakAbsAccG) {
      peakAbsAccG = absAcc;
    }
    sumSqAccG += accG * accG;

    if (fTyre > peakTyreForce_N) {
      peakTyreForce_N = fTyre;
    }
    if (fTyre <= AIRBORNE_TYRE_FORCE_THRESHOLD_N) {
      airborneSamples += 1;
    }
  }

  const packingDriftPct =
    packCount > 0 ? packSumPct / packCount : fullRunPackSumPct / n;
  const extremes = accStats?.extremes;
  peakStroke_m = extremes?.peakStroke_m ?? peakStroke_m;
  const clampedPeak_m = Number.isFinite(peakStroke_m) ? Math.max(0, peakStroke_m) : 0;

  return {
    staticSagPct: staticSag.staticSagPct,
    staticSag_mm: staticSag.staticSag_m * 1000,
    peakTravelPct: (clampedPeak_m / maxStroke_m) * 100,
    peakTravel_mm: clampedPeak_m * 1000,
    bottomOutCount: extremes?.bottomOutCount ?? bottomOuts.count,
    packingDriftPct,
    peakChassisAccG: accStats?.peakAbsG ?? peakAbsAccG,
    rmsChassisAccG: accStats?.rmsG ?? Math.sqrt(sumSqAccG / n),
    peakTyreForce_N: extremes?.peakTyreForce_N ?? peakTyreForce_N,
    airborneTime_s: extremes?.airborneTime_s ?? airborneSamples * dt_s,
  };
}
