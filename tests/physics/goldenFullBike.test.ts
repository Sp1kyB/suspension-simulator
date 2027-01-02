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
 * Moved by Stage 2.5 and Stage 3, with three courses added by T-09; every old and new figure is in docs/plan/physics-overhaul.md.
 */
const PEAK_TRAVEL_PCT: Record<
  WheelSetupId,
  Record<RearId, Record<TrailScenarioId, readonly [number, number]>>
> = {
  '29er': {
    floatX2: {
      brakingBumps: [38.5, 38.6],
      squareEdgeHits: [39.8, 53.4],
      bigDrop: [67.6, 76.5],
      bermsGOuts: [26.2, 45.7],
      mixedEnduro: [67.2, 75.8],
      rockGarden: [31.1, 58.1],
      slopedDrop: [46.4, 64.0],
      jumpLine: [39.2, 71.5],
    },
    superDeluxeCoil: {
      brakingBumps: [38.4, 35.5],
      squareEdgeHits: [39.4, 51.7],
      bigDrop: [66.9, 86.9],
      bermsGOuts: [25.6, 43.3],
      mixedEnduro: [66.2, 86.5],
      rockGarden: [30.9, 57.7],
      slopedDrop: [46.1, 68.1],
      jumpLine: [37.2, 83.6],
    },
  },
  mullet: {
    floatX2: {
      brakingBumps: [38.2, 38.9],
      squareEdgeHits: [39.5, 53.3],
      bigDrop: [67.5, 76.9],
      bermsGOuts: [26.1, 45.4],
      mixedEnduro: [67.0, 76.1],
      rockGarden: [30.8, 58.4],
      slopedDrop: [46.8, 64.4],
      jumpLine: [39.6, 70.9],
    },
    superDeluxeCoil: {
      brakingBumps: [38.1, 35.8],
      squareEdgeHits: [39.2, 51.6],
      bigDrop: [66.8, 87.1],
      bermsGOuts: [25.6, 43.0],
      mixedEnduro: [66.1, 86.7],
      rockGarden: [30.5, 58.1],
      slopedDrop: [46.3, 68.6],
      jumpLine: [37.7, 82.5],
    },
  },
  '27.5': {
    floatX2: {
      brakingBumps: [38.9, 38.7],
      squareEdgeHits: [40.2, 53.4],
      bigDrop: [68.0, 76.5],
      bermsGOuts: [26.2, 45.5],
      mixedEnduro: [67.5, 75.8],
      rockGarden: [32.6, 57.5],
      slopedDrop: [47.0, 64.0],
      jumpLine: [39.5, 71.3],
    },
    superDeluxeCoil: {
      brakingBumps: [38.8, 35.5],
      squareEdgeHits: [39.8, 51.6],
      bigDrop: [67.2, 86.9],
      bermsGOuts: [25.7, 43.1],
      mixedEnduro: [66.5, 86.5],
      rockGarden: [32.5, 57.0],
      slopedDrop: [46.6, 68.0],
      jumpLine: [38.0, 83.3],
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
