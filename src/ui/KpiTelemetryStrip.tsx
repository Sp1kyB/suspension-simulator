/**
 * Diagnostic KPI Telemetry Strip with Delta Comparison vs. Pinned Baseline A (M3-04)
 * Also hosts a zero-commit imperative DOM readout bar when in Live Drop / Dyno mode.
 */

import React, { useEffect, useRef } from 'react';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { playbackController } from '../telemetry/playbackController';

function formatDelta(
  current: number,
  baseline: number,
  unit: string,
  decimals: number,
  lowerIsBetter: boolean,
): { readonly text: string; readonly tone: 'good' | 'bad' | 'neutral' } {
  const diff = current - baseline;
  const eps = decimals === 0 ? 0.5 : Math.pow(10, -decimals) * 0.5;
  if (Math.abs(diff) < eps) {
    return { text: `0${unit} vs A`, tone: 'neutral' };
  }
  const sign = diff > 0 ? '+' : '';
  const text = `${sign}${diff.toFixed(decimals)}${unit} vs A`;
  const improved = lowerIsBetter ? diff < 0 : diff > 0;
  return { text, tone: improved ? 'good' : 'bad' };
}

export const KpiTelemetryStrip = React.memo(function KpiTelemetryStrip() {
  const staticSag = useSimConfigStore((s) => s.staticSag);
  const kpis = useSimConfigStore((s) => s.kpis);
  const pinnedBaselineKpis = useSimConfigStore((s) => s.pinnedBaselineKpis);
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

  const sagDelta = pinnedBaselineKpis
    ? formatDelta(staticSag.staticSagPct, pinnedBaselineKpis.staticSagPct, '%', 1, true)
    : null;
  const peakDelta =
    kpis && pinnedBaselineKpis
      ? formatDelta(kpis.peakTravelPct, pinnedBaselineKpis.peakTravelPct, '%', 1, true)
      : null;
  const boDelta =
    kpis && pinnedBaselineKpis
      ? formatDelta(kpis.bottomOutCount, pinnedBaselineKpis.bottomOutCount, '', 0, true)
      : null;
  const packDelta =
    kpis && pinnedBaselineKpis
      ? formatDelta(kpis.packingDriftPct, pinnedBaselineKpis.packingDriftPct, '%', 1, true)
      : null;
  const harshDelta =
    kpis && pinnedBaselineKpis
      ? formatDelta(kpis.peakChassisAccG, pinnedBaselineKpis.peakChassisAccG, 'g', 2, true)
      : null;

  return (
    <section className="kpi-strip" aria-label="Diagnostic KPI Telemetry">
      <div className="kpi-strip__header">
        <span>
          Diagnostic Telemetry {pinnedBaselineLabel ? '· Delta vs Baseline A' : ''}
        </span>
        <span>
          {simulationMode === 'trailRun' && kpis
            ? `RK4 ${computeTime_ms.toFixed(1)} ms`
            : simulationMode.toUpperCase()}
        </span>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card__label">Static Sag</span>
          <span className="kpi-card__value">{staticSag.staticSagPct.toFixed(1)}%</span>
          <span className="kpi-card__sub">{(staticSag.staticSag_m * 1000).toFixed(1)} mm</span>
          {sagDelta && (
            <span className={`kpi-delta kpi-delta--${sagDelta.tone}`}>{sagDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Peak Travel</span>
          <span className="kpi-card__value">
            {kpis ? `${kpis.peakTravelPct.toFixed(1)}%` : '—'}
          </span>
          <span className="kpi-card__sub">{kpis ? `${kpis.peakTravel_mm.toFixed(1)} mm` : 'Run pending'}</span>
          {peakDelta && (
            <span className={`kpi-delta kpi-delta--${peakDelta.tone}`}>{peakDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Bottom-Outs</span>
          <span className="kpi-card__value">{kpis ? kpis.bottomOutCount : '—'}</span>
          <span className="kpi-card__sub">≥98% debounced</span>
          {boDelta && (
            <span className={`kpi-delta kpi-delta--${boDelta.tone}`}>{boDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Packing Offset</span>
          <span className="kpi-card__value">
            {kpis ? `${kpis.packingDriftPct >= 0 ? '+' : ''}${kpis.packingDriftPct.toFixed(1)}%` : '—'}
          </span>
          <span className="kpi-card__sub">vs. static sag</span>
          {packDelta && (
            <span className={`kpi-delta kpi-delta--${packDelta.tone}`}>{packDelta.text}</span>
          )}
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label">Harshness</span>
          <span className="kpi-card__value">
            {kpis ? `${kpis.peakChassisAccG.toFixed(2)} g` : '—'}
          </span>
          <span className="kpi-card__sub">
            {kpis ? `RMS ${kpis.rmsChassisAccG.toFixed(2)} g` : 'Peak / RMS'}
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
