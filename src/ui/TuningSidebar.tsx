/**
 * Context-Aware Tuning Sidebar (M3-04)
 * Adapts dynamically to:
 *  - Fox 38 (GRIP2 16-click LSC vs. GRIP X2 18-click LSC toggle, Air PSI + 0–5 tokens)
 *  - Fox Float X2 (Air 100–300 PSI + 0–4 tokens, Twin-Tube HSC/LSC/HSR/LSR)
 *  - RS Super Deluxe Coil RC2T (300–650 lb/in coil, 2–5 preload turns, 5-pos detents, fixed HSR, 5-pos HBO)
 */

import React from 'react';
import { getDamperSpec } from '../physics/constants/oemSpecs';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { hasClimbSwitch } from '../physics/components/damper';
import type { ClickDialSpec, ClimbSwitchMode, HboPosition } from '../types/contracts';

function formatDetentText(dial: ClickDialSpec, clicksOut: number): string {
  if (dial.detentLabels) {
    return `${dial.detentLabels[clicksOut] ?? clicksOut} (${clicksOut} out)`;
  }
  return `${clicksOut} / ${dial.maxClicksOut} out`;
}

export const TuningSidebar = React.memo(function TuningSidebar() {
  const tuning = useSimConfigStore((s) => s.tuning);
  const staticSag = useSimConfigStore((s) => s.staticSag);
  const setDamperVariant = useSimConfigStore((s) => s.setDamperVariant);
  const updateTuning = useSimConfigStore((s) => s.updateTuning);
  const resetPlatformDefaults = useSimConfigStore((s) => s.resetPlatformDefaults);

  const { model, damper } = getDamperSpec(tuning.platformId, tuning.damperVariantId);
  const isFront = model.end === 'front';
  const climbSwitch: ClimbSwitchMode = tuning.climbSwitch ?? 'open';
  const sagOutOfTarget =
    !isFront &&
    tuning.rigMode !== 'directBench' &&
    (staticSag.staticSagPct < 25 || staticSag.staticSagPct > 33);

  const renderDial = (
    dial: ClickDialSpec,
    value: number,
    onChange: (nextClicksOut: number) => void,
  ) => {
    if (dial.detentLabels) {
      // 5-position discrete detent grid (RS RC2T: +2 .. -2 mapped to 0 .. 4 clicks out)
      const orderedIndices = [4, 3, 2, 1, 0];
      return (
        <div className="control-row" key={dial.label}>
          <div className="control-row__head">
            <span className="control-row__label">{dial.label}</span>
            <span className="control-row__value">{formatDetentText(dial, value)}</span>
          </div>
          <div className="chip-grid chip-grid--5" role="group" aria-label={dial.label}>
            {orderedIndices.map((clicksOut) => {
              const label = dial.detentLabels?.[clicksOut] ?? String(clicksOut);
              return (
                <button
                  key={clicksOut}
                  type="button"
                  className={`chip-btn ${value === clicksOut ? 'chip-btn--active' : ''}`}
                  aria-pressed={value === clicksOut}
                  onClick={() => onChange(clicksOut)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span className="control-row__hint">−2 Open → +2 Firm (5-position detent)</span>
        </div>
      );
    }

    return (
      <div className="control-row" key={dial.label}>
        <div className="control-row__head">
          <span className="control-row__label">{dial.label}</span>
          <span className="control-row__value">{formatDetentText(dial, value)}</span>
        </div>
        <input
          type="range"
          className="control-slider"
          aria-label={dial.label}
          min={0}
          max={dial.maxClicksOut}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <div className="control-row__head">
          <span className="control-row__hint">0 Closed (Firm)</span>
          <span className="control-row__hint">{dial.maxClicksOut} Open</span>
        </div>
      </div>
    );
  };

  return (
    <aside className="sidebar" aria-label="Suspension Tuning Controls">
      <div className="sidebar__header">
        <span className="sidebar__title">Tuning Controls</span>
        <button type="button" className="btn btn--ghost" onClick={resetPlatformDefaults}>
          Reset OEM
        </button>
      </div>

      {/* Fox 38 Damper Variant Toggle (GRIP2 vs GRIP X2) */}
      {model.availableDamperVariants.length > 1 && (
        <div className="sidebar__section">
          <div className="sidebar__section-title">
            <span>Damper Cartridge</span>
            <span>{damper.crossTalkKappa >= 0.1 ? 'VVC Bleed' : '23-Shim'}</span>
          </div>
          <div className="segmented" style={{ width: '100%' }}>
            {model.availableDamperVariants.map((variantId) => {
              const variantSpec = model.dampers[variantId];
              if (!variantSpec) return null;
              return (
                <button
                  key={variantId}
                  type="button"
                  style={{ flex: 1 }}
                  className={`segmented__btn ${
                    tuning.damperVariantId === variantId ? 'segmented__btn--active' : ''
                  }`}
                  aria-pressed={tuning.damperVariantId === variantId}
                  onClick={() => setDamperVariant(variantId)}
                >
                  {variantSpec.displayName}
                </button>
              );
            })}
          </div>
          <span className="control-row__hint">
            LSC clicks: {damper.lsc.maxClicksOut} · Cross-talk κ={damper.crossTalkKappa.toFixed(2)}
          </span>
        </div>
      )}

      {/* Spring Setup (Conditional: Air EVOL vs Linear Steel Coil) */}
      <div className="sidebar__section">
        <div className="sidebar__section-title">
          <span>Spring Setup</span>
          <span>{model.spring.displayName}</span>
        </div>

        {model.spring.type === 'air' ? (
          <>
            <div className="control-row">
              <div className="control-row__head">
                <span className="control-row__label">Air Pressure</span>
                <span className="control-row__value">{Math.round(tuning.airPsi)} PSI</span>
              </div>
              <input
                type="range"
                className="control-slider"
                aria-label="Air Pressure"
                min={model.spring.minPsi}
                max={model.spring.maxPsi}
                step={1}
                value={tuning.airPsi}
                onChange={(e) => updateTuning({ airPsi: Number(e.target.value) })}
              />
              <div className="control-row__head">
                <span className="control-row__hint">{model.spring.minPsi} PSI</span>
                <span className="control-row__hint">Stock: {model.spring.defaultPsi75kg} PSI</span>
                <span className="control-row__hint">{model.spring.maxPsi} PSI</span>
              </div>
            </div>

            <div className="control-row">
              <div className="control-row__head">
                <span className="control-row__label">Volume Spacers (Tokens)</span>
                <span className="control-row__value">
                  {tuning.volumeTokens} ({(tuning.volumeTokens * model.spring.tokenVolume_cc).toFixed(1)} cc)
                </span>
              </div>
              <div
                role="group"
                aria-label="Volume Spacers (Tokens)"
                className={`chip-grid ${
                  model.spring.maxTokens === 5 ? 'chip-grid--6' : 'chip-grid--5'
                }`}
              >
                {(() => {
                  const airSpring = model.spring;
                  return Array.from(
                    { length: airSpring.maxTokens - airSpring.minTokens + 1 },
                    (_, idx) => airSpring.minTokens + idx,
                  ).map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`chip-btn ${tuning.volumeTokens === count ? 'chip-btn--active' : ''}`}
                      aria-pressed={tuning.volumeTokens === count}
                      onClick={() => updateTuning({ volumeTokens: count })}
                    >
                      {count}
                    </button>
                  ));
                })()}
              </div>
              <span className="control-row__hint">
                {model.spring.tokenVolume_cc.toFixed(2)} cc / token · Stock: {model.spring.defaultTokens}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="control-row">
              <div className="control-row__head">
                <span className="control-row__label">Coil Spring Rate</span>
                <span className="control-row__value">{tuning.coilRate_lbIn} lb/in</span>
              </div>
              <div className="chip-grid" role="group" aria-label="Coil Spring Rate">
                {model.spring.availableRates_lbIn.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    className={`chip-btn ${tuning.coilRate_lbIn === rate ? 'chip-btn--active' : ''}`}
                    aria-pressed={tuning.coilRate_lbIn === rate}
                    onClick={() => updateTuning({ coilRate_lbIn: rate })}
                  >
                    {rate}
                  </button>
                ))}
              </div>
              <span className="control-row__hint">
                Metric steel coil · 50 lb/in steps · Stock 75 kg: {model.spring.defaultRate75kg_lbIn} lb/in
              </span>
            </div>

            <div className="control-row">
              <div className="control-row__head">
                <span className="control-row__label">Preload Collar</span>
                <span className="control-row__value">
                  {tuning.coilPreloadTurns.toFixed(2)} turns (
                  {(tuning.coilPreloadTurns * model.spring.pitch_mmPerTurn).toFixed(1)} mm)
                </span>
              </div>
              <input
                type="range"
                className="control-slider"
                aria-label="Preload Collar"
                min={model.spring.minPreloadTurns}
                max={model.spring.maxPreloadTurns}
                step={0.25}
                value={tuning.coilPreloadTurns}
                onChange={(e) => updateTuning({ coilPreloadTurns: Number(e.target.value) })}
              />
              <div className="control-row__head">
                <span className="control-row__hint">{model.spring.minPreloadTurns.toFixed(1)} turns</span>
                <span className="control-row__hint">{model.spring.maxPreloadTurns.toFixed(1)} turns</span>
              </div>
            </div>

            {sagOutOfTarget && (
              <div className="warn-banner">
                Static sag ({staticSag.staticSagPct.toFixed(1)}%) is outside the 25–33% rear target. Adjust coil rate rather than exceeding 5 preload turns.
              </div>
            )}
          </>
        )}
      </div>

      {/* Compression Damping */}
      <div className="sidebar__section">
        <div className="sidebar__section-title">
          <span>Compression</span>
          <span>0 = Closed</span>
        </div>
        {renderDial(damper.lsc, tuning.lscClicksOut, (v) => updateTuning({ lscClicksOut: v }))}
        {renderDial(damper.hsc, tuning.hscClicksOut, (v) => updateTuning({ hscClicksOut: v }))}
        {hasClimbSwitch(damper) && (
          <div className="control-row">
            <div className="control-row__head">
              <span className="control-row__label">Climb Switch</span>
              <span className="control-row__value">
                {climbSwitch === 'threshold' ? 'Threshold' : 'Open'}
              </span>
            </div>
            <div className="chip-grid chip-grid--2" role="group" aria-label="Climb Switch">
              {(['open', 'threshold'] as const).map((mode: ClimbSwitchMode) => (
                <button
                  key={mode}
                  type="button"
                  className={`chip-btn ${climbSwitch === mode ? 'chip-btn--active' : ''}`}
                  aria-pressed={climbSwitch === mode}
                  onClick={() => updateTuning({ climbSwitch: mode })}
                >
                  {mode === 'threshold' ? 'Threshold' : 'Open'}
                </button>
              ))}
            </div>
            <span className="control-row__hint">Threshold adds a firm platform for climbing</span>
          </div>
        )}
      </div>

      {/* Rebound Damping */}
      <div className="sidebar__section">
        <div className="sidebar__section-title">
          <span>Rebound</span>
          <span>0 = Closed</span>
        </div>
        {renderDial(damper.lsr, tuning.lsrClicksOut, (v) => updateTuning({ lsrClicksOut: v }))}
        {damper.hsr ? (
          renderDial(damper.hsr, tuning.hsrClicksOut, (v) => updateTuning({ hsrClicksOut: v }))
        ) : (
          <div className="readonly-pill">
            <span>HSR</span>
            <span>Internal Factory Shim (Fixed)</span>
          </div>
        )}
      </div>

      {/* RS Super Deluxe Coil RC2T 5-Position Hydraulic Bottom Out */}
      {damper.hbo && (
        <div className="sidebar__section">
          <div className="sidebar__section-title">
            <span>Hydraulic Bottom Out (HBO)</span>
            <span>Pos {tuning.hboPosition} / 5</span>
          </div>
          <div className="chip-grid chip-grid--5" role="group" aria-label="Hydraulic Bottom Out">
            {([1, 2, 3, 4, 5] as const).map((pos: HboPosition) => (
              <button
                key={pos}
                type="button"
                className={`chip-btn chip-btn--hbo ${
                  tuning.hboPosition === pos ? 'chip-btn--active' : ''
                }`}
                aria-pressed={tuning.hboPosition === pos}
                onClick={() => updateTuning({ hboPosition: pos })}
              >
                {pos}
              </button>
            ))}
          </div>
          <span className="control-row__hint">
            Final 20% stroke (52–65 mm) · Pos 1 Open → Pos 5 Firm
          </span>
        </div>
      )}
    </aside>
  );
});
