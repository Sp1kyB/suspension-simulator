/**
 * Top Control Bar: Component Selector, Mode Switch, [29er | Mullet] Wheel Setup,
 * Rider Weight + Instant Static Sag Badge & A/B Baseline Pin (M3-04)
 */

import React, { useState } from 'react';
import { GLOBAL_CHASSIS_SPEC, SAG_TARGET_PCT } from '../data/models';
import { LB_PER_KG } from '../physics/constants/oemSpecs';
import { useSimConfigStore } from '../store/useSimConfigStore';
import type { SuspensionPlatformId, WheelSetupId } from '../types/contracts';

const PLATFORM_TABS: readonly { readonly id: SuspensionPlatformId; readonly label: string }[] = [
  { id: 'fox38', label: 'Fox 38 (170 mm)' },
  { id: 'floatX2', label: 'Float X2 (230×65)' },
  { id: 'superDeluxeCoil', label: 'Super Deluxe Coil' },
];

const WHEEL_SETUPS: readonly {
  readonly id: WheelSetupId;
  readonly label: string;
  readonly title: string;
}[] = [
  { id: '29er', label: '29er', title: 'Full 29er (29" F / 29" R)' },
  { id: 'mullet', label: 'Mullet', title: 'MX Mullet (29" F / 27.5" R)' },
  { id: '27.5', label: '27.5"', title: 'Full 27.5" (27.5" F / 27.5" R)' },
];

export const TopControlBar = React.memo(function TopControlBar() {
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const wheelSetup = useSimConfigStore((s) => s.tuning.wheelSetup);
  const riderMass_kg = useSimConfigStore((s) => s.tuning.riderMass_kg);
  const weightUnit = useSimConfigStore((s) => s.weightUnit);
  const simulationMode = useSimConfigStore((s) => s.simulationMode);
  const staticSag = useSimConfigStore((s) => s.staticSag);
  const isBench = useSimConfigStore((s) => s.tuning.rigMode === 'directBench');
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);

  const setPlatform = useSimConfigStore((s) => s.setPlatform);
  const setWheelSetup = useSimConfigStore((s) => s.setWheelSetup);
  const setRiderMass = useSimConfigStore((s) => s.setRiderMass);
  const setWeightUnit = useSimConfigStore((s) => s.setWeightUnit);
  const setSimulationMode = useSimConfigStore((s) => s.setSimulationMode);
  const applyRecommendedSetup = useSimConfigStore((s) => s.applyRecommendedSetup);
  const pinBaseline = useSimConfigStore((s) => s.pinBaseline);
  const clearBaseline = useSimConfigStore((s) => s.clearBaseline);

  // Text being typed; null when the field mirrors the store
  const [weightDraft, setWeightDraft] = useState<string | null>(null);

  const isFront = platformId === 'fox38';
  const [sagMin, sagMax] = SAG_TARGET_PCT[isFront ? 'front' : 'rear'];
  const sagInTarget = staticSag.staticSagPct >= sagMin && staticSag.staticSagPct <= sagMax;

  const displayMass =
    weightUnit === 'kg' ? riderMass_kg.toFixed(1) : Math.round(riderMass_kg * LB_PER_KG).toString();
  const minDisplay =
    weightUnit === 'kg'
      ? GLOBAL_CHASSIS_SPEC.riderMassMin_kg
      : Math.round(GLOBAL_CHASSIS_SPEC.riderMassMin_kg * LB_PER_KG);
  const maxDisplay =
    weightUnit === 'kg'
      ? GLOBAL_CHASSIS_SPEC.riderMassMax_kg
      : Math.round(GLOBAL_CHASSIS_SPEC.riderMassMax_kg * LB_PER_KG);

  const commitWeight = (text: string) => {
    setWeightDraft(null);
    const raw = Number(text);
    if (text.trim() === '' || !Number.isFinite(raw)) {
      return;
    }
    setRiderMass(weightUnit === 'kg' ? raw : raw / LB_PER_KG);
  };

  const handleWeightChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    // Typing and deleting carry an inputType; spinner and arrow-key steps do not
    if ((ev.nativeEvent as Partial<InputEvent>).inputType) {
      setWeightDraft(ev.target.value);
    } else {
      commitWeight(ev.target.value);
    }
  };

  const handleWeightKeyDown = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'Enter' && weightDraft !== null) {
      commitWeight(weightDraft);
    } else if (ev.key === 'Escape') {
      setWeightDraft(null);
    }
  };

  const isLive = simulationMode !== 'trailRun';

  return (
    <header className="topbar">
      <div className="topbar__group">
        <div className="topbar__brand" title="MTB Suspension Lab">
          <span className="topbar__brand-dot" />
          <span className="topbar__brand-name">MTB Suspension Lab</span>
        </div>

        <div className="segmented" role="tablist" aria-label="Suspension Component">
          {PLATFORM_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={platformId === tab.id}
              className={`segmented__btn ${platformId === tab.id ? 'segmented__btn--active' : ''}`}
              onClick={() => setPlatform(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="topbar__group">
        <div className="segmented" role="group" aria-label="Simulation Mode">
          <button
            type="button"
            className={`segmented__btn ${!isLive ? 'segmented__btn--active' : ''}`}
            aria-pressed={!isLive}
            onClick={() => setSimulationMode('trailRun')}
          >
            Trail Run
          </button>
          <button
            type="button"
            className={`segmented__btn ${isLive ? 'segmented__btn--active' : ''}`}
            aria-pressed={isLive}
            onClick={() => {
              if (!isLive) {
                setSimulationMode('liveDrop');
              }
            }}
          >
            Live Dyno / Drop
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Wheel Setup">
          {WHEEL_SETUPS.map((ws) => (
            <button
              key={ws.id}
              type="button"
              title={ws.title}
              aria-pressed={wheelSetup === ws.id}
              className={`segmented__btn ${wheelSetup === ws.id ? 'segmented__btn--active' : ''}`}
              onClick={() => setWheelSetup(ws.id)}
            >
              {ws.label}
            </button>
          ))}
        </div>

        <div className="rider-control">
          <span className="rider-control__label">Rider</span>
          <input
            type="number"
            className="rider-control__input"
            aria-label="Rider Weight"
            value={weightDraft ?? displayMass}
            min={minDisplay}
            max={maxDisplay}
            step={weightUnit === 'kg' ? 0.5 : 1}
            onChange={handleWeightChange}
            onKeyDown={handleWeightKeyDown}
            onBlur={() => {
              if (weightDraft !== null) {
                commitWeight(weightDraft);
              }
            }}
          />
          <div className="segmented segmented--compact" role="group" aria-label="Weight Unit">
            <button
              type="button"
              className={`segmented__btn ${weightUnit === 'kg' ? 'segmented__btn--active' : ''}`}
              aria-pressed={weightUnit === 'kg'}
              onClick={() => setWeightUnit('kg')}
            >
              kg
            </button>
            <button
              type="button"
              className={`segmented__btn ${weightUnit === 'lb' ? 'segmented__btn--active' : ''}`}
              aria-pressed={weightUnit === 'lb'}
              onClick={() => setWeightUnit('lb')}
            >
              lb
            </button>
          </div>
          <button
            type="button"
            className="btn btn--ghost"
            title="Apply OEM baseline pressure / coil rate & rebound for current rider weight"
            onClick={applyRecommendedSetup}
          >
            Auto
          </button>
        </div>

        {isBench ? (
          <div
            className="sag-badge"
            title="1:1 bench drive has no frame leverage, so ride sag does not apply"
          >
            <span>SAG</span>
            <span>N/A (1:1 Bench)</span>
          </div>
        ) : (
          <div
            className={`sag-badge ${sagInTarget ? 'sag-badge--ok' : 'sag-badge--warn'}`}
            title={isFront ? 'Target Fork Sag: 15–22%' : 'Target Rear Shock Sag: 25–33%'}
          >
            <span>SAG</span>
            <span>
              {staticSag.staticSagPct.toFixed(1)}% ({(staticSag.staticSag_m * 1000).toFixed(1)} mm)
            </span>
          </div>
        )}

        {/* Always mounted at a fixed width, so pinning never reflows or wraps the bar */}
        <div className="baseline-slot">
          {pinnedBaselineLabel ? (
            <div className="baseline-pill" title={`Baseline A: ${pinnedBaselineLabel}`}>
              <span className="baseline-pill__text">A: {pinnedBaselineLabel}</span>
              <button
                type="button"
                className="baseline-pill__clear"
                aria-label="Clear Baseline A"
                onClick={clearBaseline}
              >
                ×
              </button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className={`btn ${pinnedBaselineLabel ? 'btn--pin-active' : ''}`}
          onClick={() => pinBaseline()}
          disabled={isLive}
          title={
            isLive
              ? 'Switch to Trail Run to pin Baseline A'
              : 'Pin last Trail Run & curves as Ghost Baseline A for A/B comparison'
          }
        >
          {pinnedBaselineLabel ? 'Re-Pin A' : 'Pin A'}
        </button>
      </div>
    </header>
  );
});
