/**
 * Diagnostic KPI Telemetry Strip with Delta Comparison vs. Pinned Baseline A (M3-04)
 * Also hosts a zero-commit imperative DOM readout bar when in Live Drop / Dyno mode.
 */

import React, { useEffect, useRef } from 'react';
import { SAG_TARGET_PCT, SUSPENSION_MODELS } from '../data/models';
import {
  type ComparisonContext,
  buildComparisonContext,
  useSimConfigStore,
} from '../store/useSimConfigStore';
import { playbackController } from '../telemetry/playbackController';

/** Maps a metric to a cost where lower is better; null means neither direction is better. */
type MetricScore = ((value: number) => number) | null;

const lowerIsBetter: MetricScore = (v) => v;

function formatDelta(
  current: number,
  baseline: number,
  unit: string,
  decimals: number,
  score: MetricScore,
): { readonly text: string; readonly tone: 'good' | 'bad' | 'neutral' } {
  const diff = current - baseline;
  const eps = decimals === 0 ? 0.5 : Math.pow(10, -decimals) * 0.5;
  if (Math.abs(diff) < eps) {
    return { text: `0${unit} vs A`, tone: 'neutral' };
  }
  const sign = diff > 0 ? '+' : '';
  const text = `${sign}${diff.toFixed(decimals)}${unit} vs A`;
  if (!score) {
    return { text, tone: 'neutral' };
  }
  const costChange = score(current) - score(baseline);
  if (Math.abs(costChange) < eps) {
    return { text, tone: 'neutral' };
  }
  return { text, tone: costChange < 0 ? 'good' : 'bad' };
}

/** Names of the conditions that differ between Baseline A and `b`. */
function listMismatches(a: ComparisonContext, b: ComparisonContext): string[] {
  const out: string[] = [];
  if (a.platformId !== b.platformId) out.push('component');
  if (a.scenarioId !== b.scenarioId) out.push('scenario');
  if (a.riderSpeed_mps !== b.riderSpeed_mps) out.push('speed');
  if (a.rigMode !== b.rigMode) out.push('rig mode');
  if (
    (a.pedallingTorque_Nm ?? 0) !== (b.pedallingTorque_Nm ?? 0) ||
    (a.pedallingCadence_rpm ?? 0) !== (b.pedallingCadence_rpm ?? 0)
  ) {
    out.push('pedalling');
  }
  return out;
}

export const KpiTelemetryStrip = React.memo(function KpiTelemetryStrip() {
  const staticSag = useSimConfigStore((s) => s.staticSag);
  const runKpis = useSimConfigStore((s) => s.kpis);
  const riderKpis = useSimConfigStore((s) => s.riderKpis);
  const kpisContext = useSimConfigStore((s) => s.kpisContext);
  const tuning = useSimConfigStore((s) => s.tuning);
  const trail = useSimConfigStore((s) => s.trail);
  const baselineContext = useSimConfigStore((s) => s.pinnedBaselineContext);
  const pinnedBaselineKpis = useSimConfigStore((s) => s.pinnedBaselineKpis);
  const pinnedBaselineRiderKpis = useSimConfigStore((s) => s.pinnedBaselineRiderKpis);
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);
  const computeTime_ms = useSimConfigStore((s) => s.computeTime_ms);
  const simulationMode = useSimConfigStore((s) => s.simulationMode);

  const liveStrokeRef = useRef<HTMLSpanElement | null>(null);
  const liveVelRef = useRef<HTMLSpanElement | null>(null);
  const liveForcesRef = useRef<HTMLSpanElement | null>(null);
  const liveTyreRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (simulationMode === 'trailRun') {
      return;
    }
    return playbackController.subscribeFrame((frame) => {
      const c = frame.current;
      if (liveStrokeRef.current) {
        liveStrokeRef.current.textContent = `${(c.stroke_m * 1000).toFixed(1)} mm (${c.strokePct.toFixed(1)}%)`;
      }
      if (liveVelRef.current) {
        const sign = c.shaftVel_mps >= 0 ? '+' : '';
        liveVelRef.current.textContent = `${sign}${c.shaftVel_mps.toFixed(2)} m/s`;
      }
      if (liveForcesRef.current) {
        liveForcesRef.current.textContent = `S ${Math.round(c.springForce_N)} N · D ${Math.round(
          c.dampingForce_N + c.hboForce_N,
        )} N`;
      }
      if (liveTyreRef.current) {
        liveTyreRef.current.textContent = c.airborne
          ? 'AIRBORNE'
          : `TYRE ${Math.round(c.tyreForce_N)} N`;
      }
    });
  }, [simulationMode]);

  // Trail Run metrics mean nothing in Live mode, and ride sag means nothing on the 1:1 bench
  const isTrail = simulationMode === 'trailRun';
  const isBench = tuning.rigMode === 'directBench';
  const kpis = isTrail ? runKpis : null;

  const mismatches =
    isTrail && baselineContext
      ? listMismatches(baselineContext, buildComparisonContext(tuning, trail))
      : [];
  const comparable = isTrail && mismatches.length === 0;
  // A pending solve can leave KPIs from other conditions on screen after the dials match again
  const kpisComparable =
    comparable &&
    (!baselineContext || !kpisContext || listMismatches(baselineContext, kpisContext).length === 0);
  const baseline = kpisComparable ? pinnedBaselineKpis : null;

  const [sagMin, sagMax] = SAG_TARGET_PCT[SUSPENSION_MODELS[tuning.platformId].end];
  const sagScore: MetricScore = (v) => Math.abs(v - (sagMin + sagMax) / 2);

  const sagDelta =
    comparable && !isBench && pinnedBaselineKpis
      ? formatDelta(staticSag.staticSagPct, pinnedBaselineKpis.staticSagPct, '%', 1, sagScore)
      : null;
  const peakDelta =
    kpis && baseline
      ? formatDelta(kpis.peakTravelPct, baseline.peakTravelPct, '%', 1, null)
      : null;
  const boDelta =
    kpis && baseline
      ? formatDelta(kpis.bottomOutCount, baseline.bottomOutCount, '', 0, lowerIsBetter)
      : null;
  const packDelta =
    kpis && baseline
      ? formatDelta(kpis.packingDriftPct, baseline.packingDriftPct, '%', 1, Math.abs)
      : null;
  // The full bike has a rider to measure; the single-end model only has the frame
  const harshness = !kpis
    ? null
    : riderKpis
      ? { of: 'Rider', peak_g: riderKpis.peakRiderAccG, rms_g: riderKpis.rmsRiderAccG }
      : { of: 'Frame', peak_g: kpis.peakChassisAccG, rms_g: kpis.rmsChassisAccG };
  // Rider g and frame g are different quantities, so never subtract one from the other
  const baselinePeak_g = riderKpis
    ? pinnedBaselineRiderKpis?.peakRiderAccG
    : pinnedBaselineRiderKpis
      ? undefined
      : baseline?.peakChassisAccG;
  const harshDelta =
    harshness && baseline && baselinePeak_g !== undefined
      ? formatDelta(harshness.peak_g, baselinePeak_g, 'g', 2, lowerIsBetter)
      : null;

  const noValue = isTrail ? '—' : 'N/A';

  return (
    <section className="kpi-strip" aria-label="Diagnostic KPI Telemetry">
      <div className="kpi-strip__header">
        <span>
          Diagnostic Telemetry {pinnedBaselineLabel && comparable ? '· Delta vs Baseline A' : ''}
        </span>
        {mismatches.length > 0 && (
          <span className="kpi-delta kpi-delta--bad" role="status">
            Not comparable to A (different {mismatches.join(', ')})
          </span>
        )}
        <span>
          {simulationMode === 'trailRun' && kpis
            ? `RK4 ${computeTime_ms.toFixed(1)} ms`
            : simulationMode.toUpperCase()}
        </span>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card__label">Static Sag</span>
          <span className="kpi-card__value">
            {isBench ? 'N/A' : `${staticSag.staticSagPct.toFixed(1)}%`}
          </span>
          <span className="kpi-card__sub">
            {isBench ? '1:1 Bench' : `${(staticSag.staticSag_m * 1000).toFixed(1)} mm`}
          </span>
          {sagDelta && (
            <span className={`kpi-delta kpi-delta--${sagDelta.tone}`}>{sagDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Peak Travel</span>
          <span className="kpi-card__value">
            {kpis ? `${kpis.peakTravelPct.toFixed(1)}%` : noValue}
          </span>
          <span className="kpi-card__sub">{kpis ? `${kpis.peakTravel_mm.toFixed(1)} mm` : isTrail ? 'Run pending' : 'Trail only'}</span>
          {peakDelta && (
            <span className={`kpi-delta kpi-delta--${peakDelta.tone}`}>{peakDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Bottoms</span>
          <span className="kpi-card__value">{kpis ? kpis.bottomOutCount : noValue}</span>
          <span className="kpi-card__sub">{isTrail ? '≥98% travel' : 'Trail only'}</span>
          {boDelta && (
            <span className={`kpi-delta kpi-delta--${boDelta.tone}`}>{boDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Packing</span>
          <span className="kpi-card__value">
            {kpis ? `${kpis.packingDriftPct >= 0 ? '+' : ''}${kpis.packingDriftPct.toFixed(1)}%` : noValue}
          </span>
          <span className="kpi-card__sub">{isTrail ? 'vs. sag' : 'Trail only'}</span>
          {packDelta && (
            <span className={`kpi-delta kpi-delta--${packDelta.tone}`}>{packDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">{harshness ? `${harshness.of} g` : 'Harshness'}</span>
          <span className="kpi-card__value">
            {harshness ? `${harshness.peak_g.toFixed(2)} g` : noValue}
          </span>
          <span className="kpi-card__sub">
            {harshness
              ? `RMS ${harshness.rms_g.toFixed(2)} g`
              : isTrail
                ? 'Peak / RMS'
                : 'Trail only'}
          </span>
          {harshDelta && (
            <span className={`kpi-delta kpi-delta--${harshDelta.tone}`}>{harshDelta.text}</span>
          )}
        </div>
      </div>

      {simulationMode !== 'trailRun' && (
        <div className="live-telemetry-bar" aria-label="Live Frame Readout">
          <span>
            Stroke: <strong ref={liveStrokeRef}>0.0 mm (0.0%)</strong>
          </span>
          <span>
            Vel: <strong ref={liveVelRef}>+0.00 m/s</strong>
          </span>
          <span ref={liveForcesRef}>S 0 N · D 0 N</span>
          <strong ref={liveTyreRef}>TYRE 0 N</strong>
        </div>
      )}
    </section>
  );
});
