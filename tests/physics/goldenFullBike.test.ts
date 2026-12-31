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
const WHEELS: readonly WheelSetupId[] = ['29er', 'mullet'];

const stock = (rear: RearId, wheelSetup: WheelSetupId = '29er'): BikeSetupTuning => ({
  front: { ...getDefaultTuningForPlatform('fox38'), wheelSetup },
  rear: { ...getDefaultTuningForPlatform(rear), wheelSetup },
});

const ride = (setup: BikeSetupTuning, scenarioId: TrailScenarioId) =>
  runFullBikeTrailSimulation(setup, {
    scenarioId,
    riderSpeed_mps: TRAIL_SCENARIOS[scenarioId].defaultSpeed_mps,
  });

/** Peak travel [%], fork / shock, on stock dials with a 75 kg rider at 7.5 m/s. */
const PEAK_TRAVEL_PCT: Record<
  WheelSetupId,
  Record<RearId, Record<TrailScenarioId, readonly [number, number]>>
> = {
  '29er': {
    floatX2: {
      brakingBumps: [42.0, 39.8],
      squareEdgeHits: [42.5, 53.5],
      bigDrop: [72.6, 76.7],
      bermsGOuts: [50.5, 65.1],
      mixedEnduro: [71.8, 75.8],
    },
    superDeluxeCoil: {
      brakingBumps: [41.9, 38.0],
      squareEdgeHits: [42.3, 53.8],
      bigDrop: [71.8, 87.3],
      bermsGOuts: [50.6, 76.5],
      mixedEnduro: [70.9, 87.0],
    },
  },
  mullet: {
    floatX2: {
      brakingBumps: [41.7, 40.0],
      squareEdgeHits: [42.2, 53.9],
      bigDrop: [72.4, 77.1],
      bermsGOuts: [50.5, 64.9],
      mixedEnduro: [71.6, 76.2],
    },
    superDeluxeCoil: {
      brakingBumps: [41.5, 38.3],
      squareEdgeHits: [42.0, 54.3],
      bigDrop: [71.8, 87.5],
      bermsGOuts: [50.5, 76.3],
      mixedEnduro: [70.8, 87.1],
    },
  },
};
const SAG_PCT = {
  '29er': { fox38: 20.0, floatX2: 29.6, superDeluxeCoil: 27.8 },
  mullet: { fox38: 20.0, floatX2: 29.5, superDeluxeCoil: 27.7 },
} as const;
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
          // The legs soak up the axle spikes: 0.6 g on berms to 3.4 g on the Big Drop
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

        // High-speed compression holds the bike up on square edges, low-speed on berms
        const peak = (patch: Partial<SuspensionTuningParams>, scenarioId: TrailScenarioId) =>
          kpis(patch, scenarioId).peakTravelPct;
        expect(peak({ hscClicksOut: 0 }, 'squareEdgeHits')).toBeLessThan(
          peak({ hscClicksOut: damper.hsc.maxClicksOut }, 'squareEdgeHits') - 5,
        );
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

  it('hydraulic bottom-out still acts, but only by a fraction of a point (known limit)', () => {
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
    expect(saved).toBeGreaterThan(0.1);
    expect(saved).toBeLessThan(2);
  });
});
