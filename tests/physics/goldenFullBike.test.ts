/**
 * M6-09: golden scenarios on the full bike with a rider. Peak travel is pinned so that a change to
 * any estimate shows up here; riderModel.test.ts checks the same runs against half.mjs.
 */
import { describe, expect, it } from 'vitest';
import {
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { getFrameGeometry } from '../../src/physics/constants/frameGeometry';
import {
  FullBikeLiveStepper,
  runFullBikeTrailSimulation,
  runTrailSimulation,
} from '../../src/physics/solvers';
import type {
  AirSpringSpec,
  BikeSetupTuning,
  RunKpiSummary,
  SuspensionEnd,
  SuspensionTuningParams,
  TrailScenarioId,
  WheelSetupId,
} from '../../src/types/contracts';

type RearId = 'floatX2' | 'superDeluxeCoil';
const REARS: readonly RearId[] = ['floatX2', 'superDeluxeCoil'];
const WHEELS: readonly WheelSetupId[] = ['29er', 'mullet', '27.5'];

const stock = (rear: RearId, wheelSetup: WheelSetupId = '29er'): BikeSetupTuning => ({
  front: { ...getDefaultTuningForPlatform('fox38'), wheelSetup },
  rear: { ...getDefaultTuningForPlatform(rear), wheelSetup },
});

const ride = (setup: BikeSetupTuning, scenarioId: TrailScenarioId) =>
  runFullBikeTrailSimulation(setup, {
    scenarioId,
    riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps,
  });

/**
 * Peak travel [%], fork / shock, on stock dials with a 75 kg rider at 7.5 m/s.
 * Moved by Stages 2.5, 3 and 4, with three courses added by T-09; every old and new figure is in docs/plan/physics-overhaul.md.
 */
const PEAK_TRAVEL_PCT: Record<
  WheelSetupId,
  Record<RearId, Record<TrailScenarioId, readonly [number, number]>>
> = {
  '29er': {
    floatX2: {
      brakingBumps: [44.0, 39.0],
      squareEdgeHits: [56.7, 55.7],
      bigDrop: [70.0, 75.5],
      bermsGOuts: [27.4, 45.6],
      mixedEnduro: [69.0, 74.7],
      rockGarden: [42.2, 56.1],
      slopedDrop: [47.9, 65.3],
      jumpLine: [40.3, 71.2],
    },
    superDeluxeCoil: {
      brakingBumps: [43.8, 35.8],
      squareEdgeHits: [56.5, 55.8],
      bigDrop: [68.9, 86.5],
      bermsGOuts: [26.8, 43.2],
      mixedEnduro: [67.7, 86.0],
      rockGarden: [43.6, 55.6],
      slopedDrop: [47.3, 70.5],
      jumpLine: [39.7, 82.8],
    },
  },
  mullet: {
    floatX2: {
      brakingBumps: [43.6, 39.2],
      squareEdgeHits: [56.4, 56.3],
      bigDrop: [69.8, 75.9],
      bermsGOuts: [27.4, 45.4],
      mixedEnduro: [68.8, 75.0],
      rockGarden: [41.7, 56.8],
      slopedDrop: [48.2, 65.4],
      jumpLine: [40.8, 70.7],
    },
    superDeluxeCoil: {
      brakingBumps: [43.3, 36.2],
      squareEdgeHits: [56.2, 56.6],
      bigDrop: [68.7, 86.7],
      bermsGOuts: [26.7, 42.9],
      mixedEnduro: [67.4, 86.2],
      rockGarden: [43.1, 56.5],
      slopedDrop: [47.5, 70.5],
      jumpLine: [39.8, 81.7],
    },
  },
  '27.5': {
    floatX2: {
      brakingBumps: [44.5, 39.1],
      squareEdgeHits: [57.2, 56.3],
      bigDrop: [70.4, 75.5],
      bermsGOuts: [27.5, 45.4],
      mixedEnduro: [69.3, 74.7],
      rockGarden: [44.6, 56.1],
      slopedDrop: [48.4, 65.0],
      jumpLine: [41.1, 70.9],
    },
    superDeluxeCoil: {
      brakingBumps: [44.3, 36.1],
      squareEdgeHits: [57.1, 56.5],
      bigDrop: [69.2, 86.5],
      bermsGOuts: [26.8, 43.0],
      mixedEnduro: [68.0, 86.0],
      rockGarden: [45.5, 55.6],
      slopedDrop: [47.9, 69.9],
      jumpLine: [40.2, 82.3],
    },
  },
};
const SAG_PCT: Record<
  WheelSetupId,
  { readonly fox38: number; readonly floatX2: number; readonly superDeluxeCoil: number }
> = {
  '29er': { fox38: 20.0, floatX2: 29.6, superDeluxeCoil: 26.3 },
  mullet: { fox38: 20.0, floatX2: 29.5, superDeluxeCoil: 26.2 },
  '27.5': { fox38: 20.0, floatX2: 29.4, superDeluxeCoil: 26.1 },
};
const TOLERANCE_PTS = 0.3;

describe('Golden scenarios on the full bike, 75 kg rider, stock dials', () => {
  for (const wheelSetup of WHEELS) {
    for (const rear of REARS) {
      const setup = stock(rear, wheelSetup);
      it.each(Object.keys(TRAIL_SCENARIOS) as TrailScenarioId[])(
        `${wheelSetup} fox38 + ${rear} on %s: sag, peak travel, no bottom-out`,
        (scenarioId) => {
          const { ends, riderKpis } = ride(setup, scenarioId);
          const [front, back] = PEAK_TRAVEL_PCT[wheelSetup][rear][scenarioId];
          expect(Math.abs(ends.front.kpis.peakTravelPct - front)).toBeLessThan(TOLERANCE_PTS);
          expect(Math.abs(ends.rear.kpis.peakTravelPct - back)).toBeLessThan(TOLERANCE_PTS);
          expect(ends.front.kpis.staticSagPct).toBeCloseTo(SAG_PCT[wheelSetup].fox38, 0);
          expect(ends.rear.kpis.staticSagPct).toBeCloseTo(SAG_PCT[wheelSetup][rear], 0);
          expect(ends.front.kpis.bottomOutCount + ends.rear.kpis.bottomOutCount).toBe(0);
          // The legs soak up the axle spikes: 0.6 g on the G-Outs to 3.4 g on the Big Drop
          expect(riderKpis.peakRiderAccG).toBeGreaterThan(0.5);
          expect(riderKpis.peakRiderAccG).toBeLessThan(3.6);
        },
      );
    }
  }

  it('uses less travel on impacts than the single-end model, which bolts the rider on', () => {
    for (const rear of REARS) {
      const setup = stock(rear);
      for (const scenarioId of ['squareEdgeHits', 'bigDrop'] as const) {
        const { ends } = ride(setup, scenarioId);
        for (const end of ['front', 'rear'] as const) {
          const single = runTrailSimulation(setup[end], { scenarioId, riderSpeed_mps: 7.5 });
          expect(ends[end].kpis.peakTravelPct).toBeLessThan(single.kpis.peakTravelPct - 10);
        }
      }
    }
  });
});

/** Peak shock travel [%] while the rear wheel is on the 115 mm edge of Square-Edge Hits. */
function peakOnLastEdge(setup: BikeSetupTuning): number {
  const speed_mps = TRAIL_SCENARIOS.squareEdgeHits.defaultSpeed_mps;
  const wheelbase_m = getFrameGeometry(setup.rear.wheelSetup).wheelbase_mm * 1e-3;
  const { slab } = ride(setup, 'squareEdgeHits').ends.rear;
  let peakPct = 0;
  slab.strokePct.forEach((pct, i) => {
    const pastEdge_m = slab.time_s[i]! * speed_mps - wheelbase_m - 14.5;
    if (pastEdge_m > -0.5 && pastEdge_m < 1.5) peakPct = Math.max(peakPct, pct);
  });
  return peakPct;
}

describe('The dials still do their job on the full bike', () => {
  for (const rear of REARS) {
    for (const end of ['front', 'rear'] as const) {
      const base = stock(rear);
      const { platformId, damperVariantId } = base[end];
      const model = SUSPENSION_MODELS[platformId];
      const damper = model.dampers[damperVariantId]!;
      const kpis = (patch: Partial<SuspensionTuningParams>, scenarioId: TrailScenarioId): RunKpiSummary =>
        ride({ ...base, [end]: { ...base[end], ...patch } }, scenarioId).ends[end as SuspensionEnd].kpis;

      it(`${platformId} beside ${end === 'front' ? rear : 'fox38'}`, () => {
        // Slow rebound packs down on braking bumps, fast rebound rides higher
        const pack = (lsrClicksOut: number) => kpis({ lsrClicksOut }, 'brakingBumps').packingDriftPct;
        const stockPack = pack(base[end].lsrClicksOut);
        expect(pack(0)).toBeGreaterThan(stockPack + 2);
        expect(pack(damper.lsr.maxClicksOut)).toBeLessThan(stockPack - 2);

        // High-speed compression holds the bike up on square edges, low-speed on the G-Outs
        const peak = (patch: Partial<SuspensionTuningParams>, scenarioId: TrailScenarioId) =>
          kpis(patch, scenarioId).peakTravelPct;
        // Float X2: peak on the 115 mm edge only, with the owner's approval. The whole-run peak now
        // comes from the front wheel hitting that edge and pitching load rearwards, which HSC barely
        // affects (#113)
        const edgePeak = (hscClicksOut: number) =>
          platformId === 'floatX2'
            ? peakOnLastEdge({ ...base, rear: { ...base.rear, hscClicksOut } })
            : peak({ hscClicksOut }, 'squareEdgeHits');
        expect(edgePeak(0)).toBeLessThan(edgePeak(damper.hsc.maxClicksOut) - 5);
        expect(peak({ lscClicksOut: 0 }, 'bermsGOuts')).toBeLessThan(
          peak({ lscClicksOut: damper.lsc.maxClicksOut }, 'bermsGOuts') - 0.5,
        );

        if (model.spring.type === 'air') {
          const { maxTokens } = model.spring as AirSpringSpec;
          expect(peak({ volumeTokens: maxTokens }, 'bigDrop')).toBeLessThan(
            peak({ volumeTokens: 0 }, 'bigDrop') - 5,
          );
        }
      });
    }
  }

  it('hydraulic bottom-out Pos 1 -> Pos 5 gives a meaningful travel reduction on a 2.0 m full-bike drop (#104)', () => {
    const peakOnDrop = (hboPosition: 1 | 5) => {
      const setup = stock('superDeluxeCoil');
      const stepper = new FullBikeLiveStepper(
        { ...setup, rear: { ...setup.rear, hboPosition } },
        { dropHeight_m: 2 },
      );
      let peakPct = 0;
      for (let i = 0; i < 1000; i++) {
        stepper.advance(0.001);
        peakPct = Math.max(peakPct, stepper.getLatestSample('rear').strokePct);
      }
      return peakPct;
    };
    const saved = peakOnDrop(1) - peakOnDrop(5);
    expect(saved).toBeGreaterThan(1.5);
  });
});
