/**
 * ISS-016 (viewport-bounded layout, untruncated labels), ISS-017 (Fox 38 crown bridge axis) and
 * ISS-018 (Full Bike heave against the fixed ground plane) regressions.
 */

// @ts-expect-error -- the project ships no Node typings; vitest itself runs on Node
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform, TRAIL_SCENARIOS } from '../src/data/models';
import { runTrailSimulation } from '../src/physics/solvers';
import { getFullBikeZoom } from '../src/scene/hooks/useImperativeRigSync';
import { createCrownBridgeGeometry } from '../src/scene/rigs/Fox38ProceduralRig';
import { FOX38_DIM } from '../src/scene/rigs/rigTypes';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { PlaybackController } from '../src/telemetry/playbackController';
import { KpiTelemetryStrip } from '../src/ui/KpiTelemetryStrip';
import { TopControlBar } from '../src/ui/TopControlBar';
import { installMinimalDomShim } from './helpers/minimalDomShim';

function findByClass(node: any, cls: string, out: any[] = []): any[] {
  if (node.nodeType === 1 && node.className.split(' ').includes(cls)) out.push(node);
  for (const child of node.childNodes) findByClass(child, cls, out);
  return out;
}

/** Declarations of the first rule whose selector list is exactly `selector`. */
function cssRule(selector: string): string {
  const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
}

describe('ISS-016 — top bar never wraps and labels fit their slots', () => {
  it('keeps one row with a permanently reserved, non-truncating Baseline A slot', () => {
    const restoreDom = installMinimalDomShim();
    const container: any = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(<TopControlBar />));
    expect(findByClass(container, 'baseline-slot')).toHaveLength(1); // reserved before pinning
    act(() => root.unmount());
    restoreDom();

    expect(cssRule('.topbar')).toContain('flex-wrap: nowrap');
    expect(cssRule('.baseline-slot')).toContain('flex: 0 0 200px');
    expect(cssRule('.baseline-slot .baseline-pill__text')).toContain('white-space: normal');
  });

  it('keeps every KPI label and caption within a 1280 px card', () => {
    // 1280 px leaves 74 px of text per card. Labels are proportional, so pin the set measured to fit
    // in Chromium; captions are monospace, so 12 characters is the hard budget.
    const restoreDom = installMinimalDomShim();
    const container: any = document.createElement('div');
    const root = createRoot(container);
    const initial = useSimConfigStore.getState();

    for (const mode of ['trailRun', 'liveDrop'] as const) {
      act(() => {
        initial.setSimulationMode(mode);
        root.render(<KpiTelemetryStrip />);
      });
      const labels = findByClass(container, 'kpi-card__label').map((n) => n.textContent as string);
      const subs = findByClass(container, 'kpi-card__sub').map((n) => n.textContent as string);
      expect(labels).toEqual(['Static Sag', 'Peak Travel', 'Bottoms', 'Packing', 'Harshness']);
      for (const text of subs) expect(text.length, text).toBeLessThanOrEqual(12);
    }

    act(() => root.unmount());
    useSimConfigStore.setState(initial, true);
    restoreDom();
  });
});

describe('ISS-017 — Fox 38 crown bridge spans the two stanchions', () => {
  it('has its widest axis on lateral Z and reaches past both stanchion centres', () => {
    const geometry = createCrownBridgeGeometry();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(FOX38_DIM.stanchionHalfSpacing_m * 2);
    expect(size.x).toBeLessThan(size.z / 2);
    geometry.dispose();
  });
});

describe('ISS-018 — Full Bike heave is relative to the local terrain', () => {
  for (const platformId of ['fox38', 'floatX2'] as const) {
    for (const scenarioId of ['bigDrop', 'mixedEnduro', 'bermsGOuts'] as const) {
      it(`${platformId} ${scenarioId}: a grounded bike stays at the ground plane`, () => {
        const tuning = getDefaultTuningForPlatform(platformId);
        const trail = {
          scenarioId,
          riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps,
        };
        const run = runTrailSimulation(tuning, trail);
        const controller = new PlaybackController();
        controller.ingestTrailRun({ ...run, tuning, trail });

        let worst_m = 0;
        for (let t = 0; t < run.slab.duration_s; t += 0.01) {
          controller.scrubTo(t);
          const { current, bikePose } = controller.getFrameView();
          if (!current.airborne) {
            worst_m = Math.max(worst_m, Math.abs(bikePose.chassisHeave_m));
          }
        }
        expect(worst_m).toBeLessThan(0.3);
      });
    }
  }

  it('zooms out far enough to keep an airborne bike and the ground in frame', () => {
    expect(getFullBikeZoom(-0.2)).toBe(1);
    expect(getFullBikeZoom(0.05)).toBe(1);
    for (const lift_m of [0.5, 1.3, 2.0]) {
      // Preset target y = 0.48 m, half view 0.754 m, bike top about 1.1 m above its ground pose
      expect(0.48 + 0.754 / getFullBikeZoom(lift_m)).toBeGreaterThan(1.1 + lift_m);
    }
  });
});
