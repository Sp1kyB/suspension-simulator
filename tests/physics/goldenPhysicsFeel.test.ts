import { describe, expect, it } from 'vitest';
import {
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { type ExtendedSuspensionShaftPort, createSuspensionShaftPort } from '../../src/physics/components';
import { runTrailSimulation, solveStaticSag } from '../../src/physics/solvers';
import type { AirSpringSpec, TelemetrySlab } from '../../src/types/contracts';

function findPostLandingMinStroke(slab: TelemetrySlab, dropStartTime_s: number): number {
  let peakIdx = 0;
  let peakVal = -Infinity;
  for (let i = 0; i < slab.sampleCount; i++) {
    if (slab.time_s[i]! >= dropStartTime_s && slab.stroke_m[i]! > peakVal) {
      peakVal = slab.stroke_m[i]!;
      peakIdx = i;
    }
  }
  let minAfter = Infinity;
  for (let i = peakIdx; i < slab.sampleCount; i++) {
    if (slab.stroke_m[i]! < minAfter) {
      minAfter = slab.stroke_m[i]!;
    }
  }
  return minAfter;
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
  it('adding +3 volume tokens keeps static sag within < 0.5%, raises 90%-stroke force > 35%, and reduces Big Drop bottom-out', () => {
    for (const platformId of ['fox38', 'floatX2'] as const) {
      const model = SUSPENSION_MODELS[platformId];
      const airSpec = model.spring as AirSpringSpec;
      const base = getDefaultTuningForPlatform(platformId, 75);

      const lowTokens = airSpec.defaultTokens;
      const highTokens = airSpec.defaultTokens + 3;
      expect(highTokens).toBeLessThanOrEqual(airSpec.maxTokens);

      const lowTok = { ...base, volumeTokens: lowTokens };
      const sagLow = solveStaticSag(lowTok);

      // Match static sag by bisecting airPsi for the +3 token configuration
      let loPsi = airSpec.minPsi;
      let hiPsi = airSpec.maxPsi;
      for (let i = 0; i < 25; i++) {
        const midPsi = 0.5 * (loPsi + hiPsi);
        const sagMid = solveStaticSag({ ...base, volumeTokens: highTokens, airPsi: midPsi });
        if (sagMid.staticSagPct > sagLow.staticSagPct) {
          loPsi = midPsi;
        } else {
          hiPsi = midPsi;
        }
      }
      const highTok = { ...base, volumeTokens: highTokens, airPsi: 0.5 * (loPsi + hiPsi) };
      const sagHigh = solveStaticSag(highTok);
      expect(Math.abs(sagLow.staticSagPct - sagHigh.staticSagPct)).toBeLessThan(0.5);

      const s90 = 0.9 * model.maxStroke_m;
      const portLow = createSuspensionShaftPort(lowTok, 'dynamic');
      const portHigh = createSuspensionShaftPort(highTok, 'dynamic');
      const f90Low = portLow.evaluateSpringOnly(s90, 'dynamic');
      const f90High = portHigh.evaluateSpringOnly(s90, 'dynamic');
      expect((f90High - f90Low) / f90Low).toBeGreaterThan(0.35);

      const runLow = runTrailSimulation(lowTok, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
      const runHigh = runTrailSimulation(highTok, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
      expect(runHigh.kpis.peakTravel_mm).toBeLessThan(runLow.kpis.peakTravel_mm);
    }
  });

  it('closing LSR increases Braking Bumps packing > +5% stroke; opening LSR produces Big Drop rebound overshoot (pogo)', () => {
    const base = getDefaultTuningForPlatform('fox38', 75, 'gripX2');
    const lsrSpec = SUSPENSION_MODELS.fox38.dampers.gripX2!.lsr;

    const closedLsr = { ...base, lsrClicksOut: 0 };
    const packBase = runTrailSimulation(base, { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 });
    const packClosed = runTrailSimulation(closedLsr, {
      scenarioId: 'brakingBumps',
      riderSpeed_mps: 7.5,
    });
    expect(packClosed.kpis.packingDriftPct - packBase.kpis.packingDriftPct).toBeGreaterThan(5.0);

    const openLsr = { ...base, lsrClicksOut: lsrSpec.maxClicksOut, hsrClicksOut: 8 };
    const dropOpen = runTrailSimulation(openLsr, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
    const minStrokeAfterLanding = findPostLandingMinStroke(dropOpen.slab, 5.0 / 7.5);
    expect(minStrokeAfterLanding).toBeLessThan(dropOpen.staticSag.staticSag_m);
  });

  it('separates HSC (square-edge spike) from LSC (berms/g-outs mid-stroke support)', () => {
    const base = getDefaultTuningForPlatform('fox38', 75, 'gripX2');
    const damper = SUSPENSION_MODELS.fox38.dampers.gripX2!;

    // HSC open vs closed on Square-Edge Hits vs Berms/G-Outs
    const hscOpen = { ...base, hscClicksOut: damper.hsc.maxClicksOut };
    const hscClosed = { ...base, hscClicksOut: 0 };

    const sqOpen = runTrailSimulation(hscOpen, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 });
    const sqClosed = runTrailSimulation(hscClosed, {
      scenarioId: 'squareEdgeHits',
      riderSpeed_mps: 7.5,
    });
    const bermHscOpen = runTrailSimulation(hscOpen, { scenarioId: 'bermsGOuts', riderSpeed_mps: 7.5 });
    const bermHscClosed = runTrailSimulation(hscClosed, {
      scenarioId: 'bermsGOuts',
      riderSpeed_mps: 7.5,
    });

    const sqForceDelta = findPeakAbsDampingForce(sqClosed.slab) - findPeakAbsDampingForce(sqOpen.slab);
    const bermForceDelta =
      findPeakAbsDampingForce(bermHscClosed.slab) - findPeakAbsDampingForce(bermHscOpen.slab);
    expect(sqForceDelta).toBeGreaterThan(2.5 * Math.max(1, bermForceDelta));

    // Closing LSC reduces peak mid-stroke dive on Berms/G-Outs
    const lscOpen = { ...base, lscClicksOut: damper.lsc.maxClicksOut };
    const lscClosed = { ...base, lscClicksOut: 0 };
    const bermLscOpen = runTrailSimulation(lscOpen, { scenarioId: 'bermsGOuts', riderSpeed_mps: 7.5 });
    const bermLscClosed = runTrailSimulation(lscClosed, {
      scenarioId: 'bermsGOuts',
      riderSpeed_mps: 7.5,
    });
    expect(bermLscClosed.kpis.peakTravel_mm).toBeLessThan(bermLscOpen.kpis.peakTravel_mm);
  });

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

    // ... and at least halve bumper force on Square-Edge Hits, where shaft speed is high
    const sq1 = runTrailSimulation(hbo1, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 });
    const sq5 = runTrailSimulation(hbo5, { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 });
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
