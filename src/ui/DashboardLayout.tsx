/**
 * Desktop Engineering Dashboard Layout Grid (>=1280x800) (M3-04)
 * Mounts TopControlBar, 3D Viewport frame (+ floating View/Rig toggles & zero-commit HUD),
 * TransportAndLiveBar, KpiTelemetryStrip, TuningSidebar, and the 3 fixed-axis uPlot charts.
 */

import React, { useEffect, useRef } from 'react';
import { DamperDynoChart, SpringCurveChart, TravelTraceChart } from '../charts';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { playbackController } from '../telemetry/playbackController';
import { KpiTelemetryStrip } from './KpiTelemetryStrip';
import { TopControlBar } from './TopControlBar';
import { TransportAndLiveBar } from './TransportAndLiveBar';
import { TuningSidebar } from './TuningSidebar';
import './styles.css';

export interface DashboardLayoutProps {
  readonly viewportSlot?: React.ReactNode;
  readonly onTriggerDrop?: (dropHeight_m: number) => void;
}

export function DashboardLayout({ viewportSlot, onTriggerDrop }: DashboardLayoutProps) {
  const viewportMode = useSimConfigStore((s) => s.viewportMode);
  const realisticModels = useSimConfigStore((s) => s.realisticModels);
  const capraModel = useSimConfigStore((s) => s.capraModel);
  const horstModel = useSimConfigStore((s) => s.horstModel);
  const realisticGround = useSimConfigStore((s) => s.realisticGround);
  const setRealisticGround = useSimConfigStore((s) => s.setRealisticGround);
  const xray = useSimConfigStore((s) => s.xray);
  const setXray = useSimConfigStore((s) => s.setXray);
  const setRealisticModels = useSimConfigStore((s) => s.setRealisticModels);
  const setCapraModel = useSimConfigStore((s) => s.setCapraModel);
  const setHorstModel = useSimConfigStore((s) => s.setHorstModel);
  const rigMode = useSimConfigStore((s) => s.tuning.rigMode);
  const simulationMode = useSimConfigStore((s) => s.simulationMode);
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const wheelSetup = useSimConfigStore((s) => s.tuning.wheelSetup);
  const workerError = useSimConfigStore((s) => s.workerError);

  const setViewportMode = useSimConfigStore((s) => s.setViewportMode);
  const setRigMode = useSimConfigStore((s) => s.setRigMode);

  // Zero-commit imperative DOM refs for 60 fps viewport overlay HUD
  const hudStrokeRef = useRef<HTMLSpanElement | null>(null);
  const hudVelRef = useRef<HTMLSpanElement | null>(null);
  const hudTyreRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    return playbackController.subscribeFrame((frame) => {
      const c = frame.current;
      if (hudStrokeRef.current) {
        hudStrokeRef.current.textContent = `${(c.stroke_m * 1000).toFixed(1)} mm (${c.strokePct.toFixed(1)}%)`;
      }
      if (hudVelRef.current) {
        const dir = c.shaftVel_mps >= 0 ? 'Comp' : 'Reb';
        const sign = c.shaftVel_mps >= 0 ? '+' : '';
        hudVelRef.current.textContent = `${sign}${c.shaftVel_mps.toFixed(2)} m/s (${dir})`;
      }
      if (hudTyreRef.current) {
        hudTyreRef.current.textContent =
          frame.mode === 'liveDyno'
            ? 'DYNO 1:1 ACTUATOR'
            : c.airborne
              ? 'AIRBORNE (0 N)'
              : `IN CONTACT (${Math.round(c.tyreForce_N)} N)`;
      }
    });
  }, []);

  const showRigOverride = viewportMode === 'isolated' && simulationMode !== 'liveDyno';

  return (
    <div className="dashboard-shell">
      <TopControlBar />

      <main className="dashboard-body">
        {/* Left Column: 3D Viewport + Transport/Live + Diagnostic KPIs */}
        <div className="dashboard-col-left">
          <div className="viewport-frame">
            <div className="viewport-overlay-top">
              <div className="viewport-overlay-top__group">
                <div className="segmented" role="group" aria-label="3D Viewport Mode">
                  <button
                    type="button"
                    className={`segmented__btn ${
                      viewportMode === 'fullBike' ? 'segmented__btn--active' : ''
                    }`}
                    aria-pressed={viewportMode === 'fullBike'}
                    onClick={() => setViewportMode('fullBike')}
                  >
                    Full Bike
                  </button>
                  <button
                    type="button"
                    className={`segmented__btn ${
                      viewportMode === 'isolated' ? 'segmented__btn--active' : ''
                    }`}
                    aria-pressed={viewportMode === 'isolated'}
                    onClick={() => setViewportMode('isolated')}
                  >
                    Isolated
                  </button>
                </div>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented__btn ${realisticGround ? 'segmented__btn--active' : ''}`}
                    aria-pressed={realisticGround}
                    title="Shows a dirt trail instead of the grid floor in Trail Run, Full Bike view. Changes the look only, not the results."
                    onClick={() => setRealisticGround(!realisticGround)}
                  >
                    Realistic ground
                  </button>
                  <button
                    type="button"
                    className={`segmented__btn ${xray ? 'segmented__btn--active' : ''}`}
                    aria-pressed={xray}
                    title="Makes the fork and shock bodies see-through. Changes the look only, not the results."
                    onClick={() => setXray(!xray)}
                  >
                    X-ray
                  </button>
                </div>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented__btn ${realisticModels ? 'segmented__btn--active' : ''}`}
                    aria-pressed={realisticModels}
                    title="Shows CAD models of the fork and shocks. Changes the look only, not the results."
                    onClick={() => setRealisticModels(!realisticModels)}
                  >
                    Realistic models (experimental)
                  </button>
                  <button
                    type="button"
                    className={`segmented__btn ${capraModel ? 'segmented__btn--active' : ''}`}
                    aria-pressed={capraModel}
                    title="Shows the Capra bike in the Full Bike view. The rear wheel follows the 29er / Mullet setup. Changes the look only, not the results."
                    onClick={() => setCapraModel(!capraModel)}
                  >
                    Capra model (experimental)
                  </button>
                  <button
                    type="button"
                    className={`segmented__btn ${horstModel ? 'segmented__btn--active' : ''}`}
                    aria-pressed={horstModel}
                    title="Shows a detailed Horst-link bike in the Full Bike view, with the CAD fork and shock. Changes the look only, not the results."
                    onClick={() => setHorstModel(!horstModel)}
                  >
                    Horst bike (experimental)
                  </button>
                </div>
              </div>

              {showRigOverride ? (
                <div className="segmented" role="group" aria-label="Mechanical Rig Coupling">
                  <button
                    type="button"
                    className={`segmented__btn ${
                      rigMode === 'inFrame' ? 'segmented__btn--active' : ''
                    }`}
                    aria-pressed={rigMode === 'inFrame'}
                    onClick={() => setRigMode('inFrame')}
                  >
                    In-Frame
                  </button>
                  <button
                    type="button"
                    className={`segmented__btn ${
                      rigMode === 'directBench' ? 'segmented__btn--active' : ''
                    }`}
                    aria-pressed={rigMode === 'directBench'}
                    onClick={() => setRigMode('directBench')}
                  >
                    1:1 Bench
                  </button>
                </div>
              ) : (
                <span className="baseline-pill" style={{ pointerEvents: 'none' }}>
                  <span className="baseline-pill__text">
                    Rig: {rigMode === 'directBench' ? '1:1 Direct Bench' : 'In-Frame'} ·{' '}
                    {wheelSetup === 'mullet' ? 'Mullet' : '29er'}
                  </span>
                </span>
              )}
            </div>

            {viewportSlot ?? (
              <div className="viewport-placeholder">
                <div>
                  <div className="viewport-placeholder__title">
                    3D Procedural Viewport Slot ({viewportMode === 'fullBike' ? 'Full Bike' : 'Isolated'})
                  </div>
                  <div className="viewport-placeholder__sub">
                    Active platform: <strong>{platformId}</strong> · Wheel setup:{' '}
                    <strong>{wheelSetup === 'mullet' ? '29" / 27.5" Mullet' : '29" / 29"'}</strong>.
                    No 3D viewport is mounted in this layout.
                  </div>
                </div>
              </div>
            )}

            <div className="viewport-hud" aria-label="Live Viewport Telemetry">
              <div className="viewport-hud__row">
                <span className="viewport-hud__key">Live Stroke:</span>
                <span ref={hudStrokeRef}>0.0 mm (0.0%)</span>
              </div>
              <div className="viewport-hud__row">
                <span className="viewport-hud__key">Shaft Speed:</span>
                <span ref={hudVelRef}>+0.00 m/s (Comp)</span>
              </div>
              <div className="viewport-hud__row">
                <span className="viewport-hud__key">Tyre State:</span>
                <span ref={hudTyreRef}>IN CONTACT (0 N)</span>
              </div>
            </div>
          </div>

          {workerError && (
            <div className="warn-banner" role="alert">
              Worker error: {workerError}
            </div>
          )}

          <TransportAndLiveBar onTriggerDrop={onTriggerDrop} />
          <KpiTelemetryStrip />
        </div>

        {/* Middle Column: Context-Aware Tuning Sidebar */}
        <div className="dashboard-col-mid">
          <TuningSidebar />
        </div>

        {/* Right Column: 3 Fixed-Axis uPlot Charts */}
        <div className="dashboard-col-right">
          <SpringCurveChart />
          <DamperDynoChart />
          <TravelTraceChart />
        </div>
      </main>
    </div>
  );
}
