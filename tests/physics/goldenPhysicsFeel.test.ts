import { describe, expect, it } from 'vitest';
import {
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { type ExtendedSuspensionShaftPort, createSuspensionShaftPort } from '../../src/physics/components';
import {
  type TrailSimulationResult,
  runTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';
import type {
  AirSpringSpec,
  SuspensionTuningParams,
  TelemetrySlab,
  TrailScenarioId,
} from '../../src/types/contracts';
import { ALL_VARIANTS, CORNER_WHEEL_SETUPS } from '../helpers/dialCorners';

const ALL_SETUPS = ALL_VARIANTS.flatMap(([platformId, variantId]) =>
  CORNER_WHEEL_SETUPS.map((wheelSetup) => ({ platformId, variantId, wheelSetup })),
);

/** Time integral of stroke extended past static sag after the first landing compression [mm*s]. */
function measurePogo_mms({ slab, staticSag }: TrailSimulationResult, dropStart_s: number): number {
  let peakIdx = 0;
  for (let i = 0; i < slab.sampleCount; i++) {
    if (slab.time_s[i]! >= dropStart_s && slab.stroke_m[i]! > slab.stroke_m[peakIdx]!) peakIdx = i;
  }
  let sum = 0;
  for (let i = peakIdx; i < slab.sampleCount; i++) {
    sum += Math.max(0, staticSag.staticSag_m - slab.stroke_m[i]!);
  }
  return (sum / slab.sampleRate_Hz) * 1000;
}

/** Peak compression damping force [N]. Rebound is excluded: HSC and LSC do not act on it. */
function findPeakCompressionDamping(slab: TelemetrySlab): number {
  let peak = 0;
  for (const f of slab.dampingForce_N) if (f > peak) peak = f;
  return peak;
}

function findPeakAbsDampingForce(slab: TelemetrySlab): number {
  let peak = 0;
  for (let i = 0; i < slab.sampleCount; i++) {
    const f = Math.abs(slab.dampingForce_N[i]!);
    if (f > peak) peak = f;
  }
  return peak;
}

/** Peak bottom-out bumper force [N], isolated by removing the spring from slab.springForce_N. */
function findPeakEndStopForce(slab: TelemetrySlab, port: ExtendedSuspensionShaftPort): number {
  let peak = 0;
  for (let i = 0; i < slab.sampleCount; i++) {
    const f = slab.springForce_N[i]! - port.evaluateSpringOnly(slab.stroke_m[i]!, 'dynamic');
    if (f > peak) peak = f;
  }
  return peak;
}

describe('Gate 1 — Golden Physics Feel Assertions', () => {
  // Table B stock counts are 2 (Fox 38) and 1 (Float X2). The gate holds from stock and from empty.
  for (const platformId of ['fox38', 'floatX2'] as const) {
    for (const baseline of ['stock', 'empty'] as const) {
      it(`${platformId}: +3 tokens from ${baseline} at matched sag add > 35% force at 90% stroke, only at the end`, () => {
        const model = SUSPENSION_MODELS[platformId];
        const airSpec = model.spring as AirSpringSpec;
        const lowTokens = baseline === 'stock' ? airSpec.defaultTokens : 0;
        const lowTok = { ...getDefaultTuningForPlatform(platformId, 75), volumeTokens: lowTokens };
        const highTokens = lowTokens + 3;
        expect(highTokens).toBeLessThanOrEqual(airSpec.maxTokens);
        const sagLow = solveStaticSag(lowTok);

        // Solve the pressure that restores sag, then round to the whole PSI a rider can dial in.
        // The rounding makes the sag check a real one instead of repeating the solver's own target.
        let loPsi = airSpec.minPsi;
        let hiPsi = airSpec.maxPsi;
        for (let i = 0; i < 25; i++) {
          const midPsi = 0.5 * (loPsi + hiPsi);
          const sagMid = solveStaticSag({ ...lowTok, volumeTokens: highTokens, airPsi: midPsi });
          if (sagMid.staticSagPct > sagLow.staticSagPct) loPsi = midPsi;
          else hiPsi = midPsi;
        }
        const highTok = { ...lowTok, volumeTokens: highTokens, airPsi: Math.round(loPsi) };
        const sagHigh = solveStaticSag(highTok);
        expect(Math.abs(sagLow.staticSagPct - sagHigh.staticSagPct)).toBeLessThan(0.5);

        const forceAt = (tuning: typeof lowTok, strokeFraction: number) =>
          createSuspensionShaftPort(tuning, 'dynamic').evaluateSpringOnly(
            strokeFraction * model.maxStroke_m,
            'dynamic',
          );
        expect(forceAt(highTok, 0.9) / forceAt(lowTok, 0.9) - 1).toBeGreaterThan(0.35);
        // Ramp ratio: tokens steepen mid-to-end stroke while the early stroke barely changes
        const ramp = (tuning: typeof lowTok) => forceAt(tuning, 0.9) / forceAt(tuning, 0.5);
        expect(ramp(highTok) / ramp(lowTok)).toBeGreaterThan(1.25);
        expect(Math.abs(forceAt(highTok, 0.3) / forceAt(lowTok, 0.3) - 1)).toBeLessThan(0.05);

        const trail = { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 } as const;
        const runLow = runTrailSimulation(lowTok, trail);
        const runHigh = runTrailSimulation(highTok, trail);
        expect(runHigh.kpis.peakTravel_mm).toBeLessThan(runLow.kpis.peakTravel_mm);
      });
    }
  }

  for (const { platformId, variantId, wheelSetup } of ALL_SETUPS) {
    const label = `${platformId}/${variantId} ${wheelSetup}`;
    const base = { ...getDefaultTuningForPlatform(platformId, 75, variantId), wheelSetup };
    const damper = SUSPENSION_MODELS[platformId].dampers[variantId]!;
    const ride = (dials: Partial<SuspensionTuningParams>, scenarioId: TrailScenarioId) =>
      runTrailSimulation({ ...base, ...dials }, { scenarioId, riderSpeed_mps: 7.5 });

    it(`${label}: closing LSR packs > +5% stroke on Braking Bumps; opening LSR alone adds Big Drop pogo`, () => {
      const packing = (dials: Partial<SuspensionTuningParams>) =>
        ride(dials, 'brakingBumps').kpis.packingDriftPct;
      expect(packing({ lsrClicksOut: 0 }) - packing({})).toBeGreaterThan(5.0);

      // Only LSR moves; HSR stays at its base click
      const pogo = (dials: Partial<SuspensionTuningParams>) =>
        measurePogo_mms(ride(dials, 'bigDrop'), 5.0 / 7.5);
      const closed = pogo({ lsrClicksOut: 0 });
      const stock = pogo({});
      const open = pogo({ lsrClicksOut: damper.lsr.maxClicksOut });
      expect(open).toBeGreaterThan(1.1 * stock);
      expect(stock).toBeGreaterThan(1.1 * closed);
      expect(open).toBeGreaterThan(1.5 * closed);
    });

    it(`${label}: separates HSC (square-edge spike) from LSC (berm support)`, () => {
      const openHsc = { hscClicksOut: damper.hsc.maxClicksOut };
      const closedHsc = { hscClicksOut: 0 };
      const hscDelta = (scenarioId: TrailScenarioId, peak: (slab: TelemetrySlab) => number) =>
        peak(ride(closedHsc, scenarioId).slab) - peak(ride(openHsc, scenarioId).slab);
      // Whole-stroke peak, and the compression side alone: berm peaks are rebound forces, so the
      // whole-stroke peak cannot see HSC leaking into low-speed compression
      for (const peak of [findPeakAbsDampingForce, findPeakCompressionDamping]) {
        expect(hscDelta('squareEdgeHits', peak)).toBeGreaterThan(
          2.5 * Math.max(1, hscDelta('bermsGOuts', peak)),
        );
      }

      // Closing LSC reduces peak mid-stroke dive on Berms/G-Outs by a visible amount
      const bermLscOpen = ride({ lscClicksOut: damper.lsc.maxClicksOut }, 'bermsGOuts');
      const bermLscClosed = ride({ lscClicksOut: 0 }, 'bermsGOuts');
      expect(bermLscOpen.kpis.peakTravelPct - bermLscClosed.kpis.peakTravelPct).toBeGreaterThan(
        0.25,
      );
    });
  }

  it('RC2T 5-pos HBO (Pos 1 -> Pos 5) reduces Big Drop bottom-out without altering < 75% stroke force', () => {
    const base = getDefaultTuningForPlatform('superDeluxeCoil', 75, 'rc2t');
    const hbo1 = { ...base, hboPosition: 1 as const };
    const hbo5 = { ...base, hboPosition: 5 as const };

    const port1 = createSuspensionShaftPort(hbo1, 'dynamic');
    const port5 = createSuspensionShaftPort(hbo5, 'dynamic');

    // Bit-for-bit identical force below 75% stroke
    for (const frac of [0.1, 0.35, 0.55, 0.74]) {
      const s = frac * port1.maxStroke_m;
      const b1 = port1.evaluateShaftForces(s, 1.5, 0);
      const b5 = port5.evaluateShaftForces(s, 1.5, 0);
      expect(b5.total_N).toBe(b1.total_N);
      expect(b5.hbo_N).toBe(0);
    }

    const run1 = runTrailSimulation(hbo1, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
    const run5 = runTrailSimulation(hbo5, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
    expect(run5.kpis.peakTravel_mm).toBeLessThan(run1.kpis.peakTravel_mm);

    // Pos 5 must prevent the Big Drop bottom-out that Pos 1 suffers, with >= 10% less bumper force
    expect(run1.kpis.bottomOutCount).toBeGreaterThanOrEqual(1);
    expect(run5.kpis.bottomOutCount).toBe(0);
    expect(findPeakEndStopForce(run5.slab, port5)).toBeLessThan(
      0.9 * findPeakEndStopForce(run1.slab, port1),
    );

    // ... and at least halve bumper force on Square-Edge Hits at 15 m/s. The §2.3 edges do not
    // bottom the stock coil out at 7.5 m/s, so only a fast run exercises the HBO there.
    const sq1 = runTrailSimulation(hbo1, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 15 });
    const sq5 = runTrailSimulation(hbo5, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 15 });
    expect(sq5.kpis.bottomOutCount).toBeLessThan(sq1.kpis.bottomOutCount);
    expect(findPeakEndStopForce(sq5.slab, port5)).toBeLessThan(
      0.5 * findPeakEndStopForce(sq1.slab, port1),
    );
  });

  it('supports both 29er and mullet wheel setups end-to-end on rear shocks', () => {
    const t29 = { ...getDefaultTuningForPlatform('floatX2', 75), wheelSetup: '29er' as const };
    const tMx = { ...getDefaultTuningForPlatform('floatX2', 75), wheelSetup: 'mullet' as const };

    const run29 = runTrailSimulation(t29, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 });
    const runMx = runTrailSimulation(tMx, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 });

    expect(Number.isFinite(run29.kpis.peakTravelPct)).toBe(true);
    expect(Number.isFinite(runMx.kpis.peakTravelPct)).toBe(true);
    expect(runMx.kpis.peakChassisAccG).not.toBe(run29.kpis.peakChassisAccG);
  });
});
