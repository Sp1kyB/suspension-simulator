/**
 * Transport & Live Excitation Bar (M3-04)
 * - Trail Run: scenario dropdown, speed slider, play/pause, slow-mo rate & zero-commit DOM scrubber
 * - Live Mode: Drop Test trigger (0.5–2.0 m) OR Dyno Shaker (0.5–15 Hz, amplitude)
 */

import React, { useEffect, useRef, useState } from 'react';
import { SUSPENSION_MODELS, TRAIL_SCENARIOS } from '../data/models';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { playbackController } from '../telemetry/playbackController';
import type { TrailScenarioId } from '../types/contracts';
import { getPhysicsWorkerClient } from '../worker/workerClient';

const SCENARIO_LIST: readonly TrailScenarioId[] = [
  'mixedEnduro',
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'rockGarden',
  'slopedDrop',
  'jumpLine',
];

const PLAYBACK_RATES: readonly number[] = [0.1, 0.25, 0.5, 1.0];

export interface TransportAndLiveBarProps {
  readonly onTriggerDrop?: (dropHeight_m: number) => void;
}

export const TransportAndLiveBar = React.memo(function TransportAndLiveBar({
  onTriggerDrop,
}: TransportAndLiveBarProps) {
  const simulationMode = useSimConfigStore((s) => s.simulationMode);
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const trail = useSimConfigStore((s) => s.trail);
  const liveDrop = useSimConfigStore((s) => s.liveDrop);
  const liveDyno = useSimConfigStore((s) => s.liveDyno);
  const liveDynoRunning = useSimConfigStore((s) => s.liveDynoRunning);
  const isComputing = useSimConfigStore((s) => s.isComputing);

  const setSimulationMode = useSimConfigStore((s) => s.setSimulationMode);
  const setTrailScenario = useSimConfigStore((s) => s.setTrailScenario);
  const setRiderSpeed = useSimConfigStore((s) => s.setRiderSpeed);
  const setTrailPedalling = useSimConfigStore((s) => s.setTrailPedalling);
  const setLiveDropHeight = useSimConfigStore((s) => s.setLiveDropHeight);
  const setLiveDynoConfig = useSimConfigStore((s) => s.setLiveDynoConfig);
  const setLiveDynoRunning = useSimConfigStore((s) => s.setLiveDynoRunning);

  // Low-frequency transport UI state (updates only on play/pause/rate changes, never 60 Hz)
  const [transport, setTransport] = useState(() => playbackController.getTransportSnapshot());
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const timeLabelRef = useRef<HTMLSpanElement | null>(null);

  // Set while the thumb is held: releases the drag and restores the prior play state
  const endScrubRef = useRef<(() => void) | null>(null);

  const handleScrubStart = (ev: React.PointerEvent<HTMLInputElement>) => {
    if (ev.button !== 0 || endScrubRef.current) {
      return;
    }
    const wasPlaying = playbackController.getTransportSnapshot().isPlaying;
    playbackController.pause();
    const end = () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      endScrubRef.current = null;
      if (wasPlaying) {
        playbackController.play();
      }
    };
    // On window, so a release away from the slider still ends the drag
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    endScrubRef.current = end;
  };

  useEffect(() => () => endScrubRef.current?.(), []);

  useEffect(() => {
    const unsubTransport = playbackController.subscribeTransport((snap) => {
      setTransport(snap);
    });
    const unsubFrame = playbackController.subscribeFrame((frame) => {
      if (frame.mode !== 'trailRun') {
        return;
      }
      const duration = frame.duration_s > 0 ? frame.duration_s : 1;
      const ratio = Math.max(0, Math.min(1, frame.playheadTime_s / duration));
      if (scrubberRef.current) {
        scrubberRef.current.value = String(Math.round(ratio * 1000));
      }
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = `${frame.playheadTime_s.toFixed(2)}/${frame.duration_s.toFixed(1)}s`;
      }
    });
    return () => {
      unsubTransport();
      unsubFrame();
    };
  }, []);

  const handleScrub = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(ev.target.value);
    const duration = playbackController.getActiveSlab()?.duration_s ?? 0;
    if (duration > 0 && Number.isFinite(val)) {
      playbackController.scrubTo((val / 1000) * duration);
    }
  };

  if (simulationMode === 'trailRun') {
    const scenarioMeta = TRAIL_SCENARIOS[trail.scenarioId];
    return (
      <section className="transport-bar" aria-label="Trail Run Playback Controls">
        <div className="transport-bar__row">
          <select
            className="transport-select"
            aria-label="Trail Scenario"
            value={trail.scenarioId}
            onChange={(e) => setTrailScenario(e.target.value as TrailScenarioId)}
          >
            {SCENARIO_LIST.map((id) => (
              <option key={id} value={id}>
                {TRAIL_SCENARIOS[id].name}
              </option>
            ))}
          </select>

          <div className="inline-slider-group">
            <span className="inline-slider-group__label">Speed</span>
            <input
              type="range"
              className="control-slider"
              aria-label="Speed"
              min={scenarioMeta.minSpeed_mps}
              max={scenarioMeta.maxSpeed_mps}
              step={0.5}
              value={trail.riderSpeed_mps}
              onChange={(e) => setRiderSpeed(Number(e.target.value))}
            />
            <span className="inline-slider-group__val">
              {trail.riderSpeed_mps.toFixed(1)} m/s
            </span>
          </div>

          <div className="inline-slider-group">
            <span className="inline-slider-group__label">Pedal</span>
            <input
              type="range"
              className="control-slider"
              aria-label="Pedal Torque"
              min={0}
              max={160}
              step={5}
              value={trail.pedalling?.meanCrankTorque_Nm ?? 0}
              onChange={(e) => setTrailPedalling({ meanCrankTorque_Nm: Number(e.target.value) })}
            />
            <span className="inline-slider-group__val">
              {(trail.pedalling?.meanCrankTorque_Nm ?? 0) > 0
                ? `${Math.round(trail.pedalling!.meanCrankTorque_Nm)} N·m`
                : 'Coast'}
            </span>
          </div>

          {(trail.pedalling?.meanCrankTorque_Nm ?? 0) > 0 && (
            <div className="inline-slider-group">
              <span className="inline-slider-group__label">Cadence</span>
              <input
                type="range"
                className="control-slider"
                aria-label="Pedal Cadence"
                min={40}
                max={120}
                step={5}
                value={trail.pedalling?.cadence_rpm ?? 80}
                onChange={(e) => setTrailPedalling({ cadence_rpm: Number(e.target.value) })}
              />
              <span className="inline-slider-group__val">
                {Math.round(trail.pedalling?.cadence_rpm ?? 80)} rpm
              </span>
            </div>
          )}

          {isComputing && <span className="control-row__hint">Solving…</span>}
        </div>

        <div className="transport-bar__row">
          <button
            type="button"
            className={`btn ${transport.isPlaying ? '' : 'btn--primary'}`}
            onClick={() => playbackController.togglePlay()}
          >
            {transport.isPlaying ? 'Pause' : 'Play'}
          </button>

          <div className="segmented segmented--compact" role="group" aria-label="Playback Speed">
            {PLAYBACK_RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                className={`segmented__btn ${
                  Math.abs(transport.playbackRate - rate) < 1e-3 ? 'segmented__btn--active' : ''
                }`}
                aria-pressed={Math.abs(transport.playbackRate - rate) < 1e-3}
                onClick={() => playbackController.setPlaybackRate(rate)}
              >
                {rate}×
              </button>
            ))}
          </div>

          <input
            ref={scrubberRef}
            type="range"
            className="transport-scrubber"
            aria-label="Timeline Scrubber"
            min={0}
            max={1000}
            defaultValue={0}
            onChange={handleScrub}
            onPointerDown={handleScrubStart}
          />
          <span ref={timeLabelRef} className="transport-time">
            0.00/0.0s
          </span>
        </div>
      </section>
    );
  }

  // Live Drop Test / Live Dyno Shaker Controls
  const [minAmp_m, maxAmp_m] = SUSPENSION_MODELS[platformId].dynoAmplitudeRange_m;

  return (
    <section className="transport-bar" aria-label="Live Excitation Controls">
      <div className="transport-bar__row">
        <div className="segmented" role="group" aria-label="Live Sub-Mode">
          <button
            type="button"
            className={`segmented__btn ${
              simulationMode === 'liveDrop' ? 'segmented__btn--active' : ''
            }`}
            aria-pressed={simulationMode === 'liveDrop'}
            onClick={() => setSimulationMode('liveDrop')}
          >
            Drop Test
          </button>
          <button
            type="button"
            className={`segmented__btn ${
              simulationMode === 'liveDyno' ? 'segmented__btn--active' : ''
            }`}
            aria-pressed={simulationMode === 'liveDyno'}
            onClick={() => setSimulationMode('liveDyno')}
          >
            Dyno Shaker (1:1)
          </button>
        </div>

        <span className="control-row__hint">
          Live dial changes apply immediately without resetting state (dt_wall ≤ 50 ms)
        </span>
      </div>

      {simulationMode === 'liveDrop' ? (
        <div className="transport-bar__row">
          <div className="inline-slider-group">
            <span className="inline-slider-group__label">Drop Height</span>
            <input
              type="range"
              className="control-slider"
              aria-label="Drop Height"
              min={0.5}
              max={2.0}
              step={0.05}
              value={liveDrop.dropHeight_m}
              onChange={(e) => setLiveDropHeight(Number(e.target.value))}
            />
            <span className="inline-slider-group__val">
              {liveDrop.dropHeight_m.toFixed(2)} m
            </span>
          </div>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              if (onTriggerDrop) {
                onTriggerDrop(liveDrop.dropHeight_m);
              } else {
                getPhysicsWorkerClient().triggerDrop(liveDrop.dropHeight_m);
              }
            }}
          >
            Drop Now
          </button>
        </div>
      ) : (
        <div className="transport-bar__row">
          <div className="inline-slider-group">
            <span className="inline-slider-group__label">Freq</span>
            <input
              type="range"
              className="control-slider"
              aria-label="Freq"
              min={0.5}
              max={15.0}
              step={0.1}
              value={liveDyno.frequency_Hz}
              onChange={(e) => setLiveDynoConfig({ frequency_Hz: Number(e.target.value) })}
            />
            <span className="inline-slider-group__val">
              {liveDyno.frequency_Hz.toFixed(1)} Hz
            </span>
          </div>

          <div className="inline-slider-group">
            <span className="inline-slider-group__label">Amp</span>
            <input
              type="range"
              className="control-slider"
              aria-label="Amp"
              min={Math.round(minAmp_m * 1000)}
              max={Math.round(maxAmp_m * 1000)}
              step={1}
              value={Math.round(liveDyno.amplitude_m * 1000)}
              onChange={(e) => setLiveDynoConfig({ amplitude_m: Number(e.target.value) / 1000 })}
            />
            <span className="inline-slider-group__val">
              {Math.round(liveDyno.amplitude_m * 1000)} mm
            </span>
          </div>

          <button
            type="button"
            className={`btn ${liveDynoRunning ? '' : 'btn--primary'}`}
            onClick={() => setLiveDynoRunning(!liveDynoRunning)}
          >
            {liveDynoRunning ? 'Pause Shaker' : 'Run Shaker'}
          </button>
        </div>
      )}
    </section>
  );
});
