/**
 * #112 / #113: stock rebound shaft speed against measured enduro rides.
 *
 * The bands are the p95 values computed from sghctoma/sst (docs/audits/telemetry-review-v2.1.1.md,
 * S1). Their two ends are the same recordings with a 51 ms and an 11 ms speed filter. Speeds under
 * 20 mm/s are left out, as they were there. No coil shock was recorded, so the coil is held to the
 * same rear band.
 */
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../../src/physics/constants/oemSpecs';
import { runFullBikeTrailSimulation } from '../../src/physics/solvers';
import type { SuspensionEnd, TrailScenarioId } from '../../src/types/contracts';

// The fork uses the measured S1 band. It was held to [550, 620] from #138 until Stage 4, when bumps
// began to push the wheel back along the fork's slope (F-06) and its speeds rose to S1's (owner-approved
// 2027-01-02). Rear stays locked to the measured enduro band, its floor lowered from 240 to 238 mm/s
// with the owner's approval when the berm cornering load was removed (2027-01-02).
const REBOUND_P95_BAND_MM_S = { front: [651, 730], rear: [238, 248] } as const;
const MIN_SPEED_MM_S = 20;
/** The pool the bands were agreed on (#138). Courses added later (T-09) are not in it, so the check stays as it was. */
const BAND_COURSES: readonly TrailScenarioId[] = [
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'mixedEnduro',
];

/** p95 rebound shaft speed [mm/s], the five band courses pooled, stock dials, 75 kg, 7.5 m/s. */
function reboundP95_mm_s(
  forkDamper: 'grip2' | 'gripX2',
  rearId: 'floatX2' | 'superDeluxeCoil',
): Record<SuspensionEnd, number> {
  const setup = {
    front: getDefaultTuningForPlatform('fox38', 75, forkDamper),
    rear: getDefaultTuningForPlatform(rearId, 75),
  };
  const speeds: Record<SuspensionEnd, number[]> = { front: [], rear: [] };
  for (const scenarioId of BAND_COURSES) {
    const { ends } = runFullBikeTrailSimulation(setup, { scenarioId, riderSpeed_mps: 7.5 });
    for (const end of ['front', 'rear'] as const) {
      for (const v_mps of ends[end].slab.shaftVel_mps) {
        if (v_mps * 1000 < -MIN_SPEED_MM_S) speeds[end].push(-v_mps * 1000);
      }
    }
  }
  const p95 = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(0.95 * v.length)]!;
  return { front: p95(speeds.front), rear: p95(speeds.rear) };
}

describe('#112, #113, #138 — stock rebound p95 matches target bands and avoids bigDrop top-out', () => {
  for (const forkDamper of ['gripX2', 'grip2'] as const) {
    for (const rearId of ['floatX2', 'superDeluxeCoil'] as const) {
      it(`fox38/${forkDamper} + ${rearId}`, () => {
        const p95 = reboundP95_mm_s(forkDamper, rearId);
        for (const end of ['front', 'rear'] as const) {
          const [min, max] = REBOUND_P95_BAND_MM_S[end];
          expect(p95[end], `${end} rebound p95`).toBeGreaterThanOrEqual(min);
          expect(p95[end], `${end} rebound p95`).toBeLessThanOrEqual(max);
        }

        // #138 regression: no post-landing top-out (stroke <= 1 mm) on Big Drop at stock dials
        const setup = {
          front: getDefaultTuningForPlatform('fox38', 75, forkDamper),
          rear: getDefaultTuningForPlatform(rearId, 75),
        };
        const { ends } = runFullBikeTrailSimulation(setup, {
          scenarioId: 'bigDrop',
          riderSpeed_mps: 7.5,
        });
        for (const end of ['front', 'rear'] as const) {
          const { slab } = ends[end];
          let peakIdx = 0;
          for (let i = 0; i < slab.sampleCount; i++) {
            if (slab.stroke_m[i]! > slab.stroke_m[peakIdx]!) peakIdx = i;
          }
          let minAfterPeak_m = Infinity;
          for (let i = peakIdx; i < slab.sampleCount; i++) {
            minAfterPeak_m = Math.min(minAfterPeak_m, slab.stroke_m[i]!);
          }
          expect(minAfterPeak_m, `${end} min stroke after bigDrop peak [m]`).toBeGreaterThan(0.001);
        }
      });
    }
  }
});
