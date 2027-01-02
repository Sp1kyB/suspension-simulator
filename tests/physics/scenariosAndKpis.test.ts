import { describe, expect, it } from 'vitest';
import {
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { computeRunKpis } from '../../src/physics/kpi/computeKpis';
import { LiveSimulationStepper, runTrailSimulation } from '../../src/physics/solvers';
import {
  evaluateRawTerrainElevation_m,
  getScenarioHitWindows,
  sampleTerrain,
} from '../../src/physics/tracks/scenarios';
import {
  TELEMETRY_CHANNEL_COUNT,
  type StaticSagResult,
  type SuspensionPlatformId,
  type SuspensionTuningParams,
  type TelemetrySlab,
  type TrailScenarioId,
} from '../../src/types/contracts';
import { ALL_VARIANTS } from '../helpers/dialCorners';

function makeMockSlab(sampleCount: number, sampleRate_Hz: number): TelemetrySlab {
  const bytesPerChannel = sampleCount * Float32Array.BYTES_PER_ELEMENT;
  const buffer = new ArrayBuffer(TELEMETRY_CHANNEL_COUNT * bytesPerChannel);
  const view = (idx: number) => new Float32Array(buffer, idx * bytesPerChannel, sampleCount);
  return {
    buffer,
    sampleCount,
    sampleRate_Hz,
    duration_s: (sampleCount - 1) / sampleRate_Hz,
    time_s: view(0),
    stroke_m: view(1),
    strokePct: view(2),
    shaftVel_mps: view(3),
    wheelTravel_m: view(4),
    terrainZ_m: view(5),
    sprungZ_m: view(6),
    unsprungZ_m: view(7),
    sprungAccG: view(8),
    springForce_N: view(9),
    dampingForce_N: view(10),
    hboForce_N: view(11),
    tyreForce_N: view(12),
    rockerAngle_rad: view(13),
    wheelOmega_radps: view(14),
    tyreSlipRatio: view(15),
  };
}

describe('M2-05: Trail Scenarios & Terrain Input', () => {
  const allScenarios: TrailScenarioId[] = [
    'brakingBumps',
    'squareEdgeHits',
    'bigDrop',
    'bermsGOuts',
    'mixedEnduro',
    'rockGarden',
    'slopedDrop',
    'jumpLine',
  ];

  it('produces finite elevation, velocity, and external G across full duration for all 8 scenarios', () => {
    for (const id of allScenarios) {
      const meta = TRAIL_SCENARIOS[id];
      for (let i = 0; i <= 400; i++) {
        const t = (meta.duration_s * i) / 400;
        const sFront = sampleTerrain(id, t, meta.defaultSpeed_mps, 'front', '29er');
        const sRearMullet = sampleTerrain(id, t, meta.defaultSpeed_mps, 'rear', 'mullet');
        expect(Number.isFinite(sFront.elevation_m)).toBe(true);
        expect(Number.isFinite(sFront.velocity_mps)).toBe(true);
        expect(Number.isFinite(sFront.externalG)).toBe(true);
        expect(Number.isFinite(sRearMullet.elevation_m)).toBe(true);
        expect(Number.isFinite(sRearMullet.velocity_mps)).toBe(true);
        expect(Number.isFinite(sRearMullet.externalG)).toBe(true);
      }
      expect(getScenarioHitWindows(id, meta.defaultSpeed_mps).length).toBeGreaterThan(0);
    }
  });

  it('matches bigDrop platform (1.35 m -> 0 m) and bermsGOuts peak (+1.35 g)', () => {
    const startDrop = sampleTerrain('bigDrop', 0.0, 7.5, 'front', '29er');
    const afterDrop = sampleTerrain('bigDrop', 1.0, 7.5, 'front', '29er');
    expect(startDrop.elevation_m).toBeCloseTo(1.35, 3);
    expect(afterDrop.elevation_m).toBeCloseTo(0.0, 3);

    const bermPeak = sampleTerrain('bermsGOuts', 1.9, 7.5, 'front', '29er');
    expect(bermPeak.externalG).toBeCloseTo(1.35, 3);

    // Braking bumps apply opposite weight transfer front (+0.25 g) vs rear (-0.15 g)
    const brakeFront = sampleTerrain('brakingBumps', 1.2, 7.5, 'front', '29er');
    const brakeRear = sampleTerrain('brakingBumps', 1.2, 7.5, 'rear', '29er');
    expect(brakeFront.externalG).toBeCloseTo(0.25, 3);
    expect(brakeRear.externalG).toBeCloseTo(-0.15, 3);
  });

  it('rolls the smaller mullet rear wheel over a square edge more sharply than the 29er wheel', () => {
    // A 353 mm wheel meets the same edge at a steeper angle than a 372 mm one
    const speed = 7.5;
    let peakVel29 = 0;
    let peakVelMullet = 0;
    for (let t = 1.90; t <= 2.00; t += 0.0005) {
      const s29 = sampleTerrain('squareEdgeHits', t, speed, 'rear', '29er');
      const sMx = sampleTerrain('squareEdgeHits', t, speed, 'rear', 'mullet');
      if (s29.velocity_mps > peakVel29) peakVel29 = s29.velocity_mps;
      if (sMx.velocity_mps > peakVelMullet) peakVelMullet = sMx.velocity_mps;
    }
    expect(peakVelMullet).toBeGreaterThan(peakVel29);
  });
});

describe('M2-05: Hysteresis-Debounced KPI Calculator', () => {
  it('counts distinct bottom-out excursions without double-counting chatter around 98%', () => {
    const maxStroke = 0.10;
    const slab = makeMockSlab(100, 100);
    const staticSag: StaticSagResult = {
      staticSag_m: 0.02,
      staticSagPct: 20,
      wheelSag_m: 0.02,
      eqSprungZ_m: -0.025,
      eqUnsprungZ_m: -0.005,
      eqShaftForce_N: 300,
      motionRatioAtSag: 1.0,
    };

    for (let i = 0; i < 100; i++) {
      slab.time_s[i] = i * 0.01;
      slab.tyreForce_N[i] = 500;
      slab.sprungAccG[i] = 0;
      slab.stroke_m[i] = 0.03; // +10% deeper than sag
    }

    // Excursion 1 with chatter oscillating between 95% and 99% (should count ONCE)
    slab.stroke_m[10] = 0.0985;
    slab.stroke_m[11] = 0.095;
    slab.stroke_m[12] = 0.099;
    slab.stroke_m[13] = 0.092;
    slab.stroke_m[14] = 0.0995;

    // Drops below 90% -> re-arms
    slab.stroke_m[20] = 0.085;

    // Excursion 2
    slab.stroke_m[30] = 0.0982;
    slab.stroke_m[31] = 0.100;

    // Airborne window: 5 samples with 0 tyre force
    for (let i = 50; i < 55; i++) {
      slab.tyreForce_N[i] = 0;
    }

    // Accel spike
    slab.sprungAccG[40] = -3.0;

    const kpis = computeRunKpis(slab, staticSag, maxStroke, [[0.6, 0.9]]);
    expect(kpis.bottomOutCount).toBe(2);
    expect(kpis.peakTravelPct).toBeCloseTo(100.0, 4);
    expect(kpis.packingDriftPct).toBeCloseTo(10.0, 4); // 0.03 vs 0.02 inside [0.6, 0.9]
    expect(kpis.peakChassisAccG).toBeCloseTo(3.0, 4);
    expect(kpis.rmsChassisAccG).toBeCloseTo(Math.sqrt(9 / 100), 4);
    expect(kpis.airborneTime_s).toBeCloseTo(0.05, 6);
  });
});

const PLATFORMS: readonly SuspensionPlatformId[] = ['fox38', 'floatX2', 'superDeluxeCoil'];

describe('ISS-008 / ISS-009 — runs start and settle at the displayed static sag', () => {
  it('starts with zero chassis acceleration across springs, masses and wheel setups', () => {
    const tunings: SuspensionTuningParams[] = PLATFORMS.flatMap((id) =>
      [54, 75, 115].flatMap((kg) =>
        (['29er', 'mullet'] as const).map((wheelSetup) => ({
          ...getDefaultTuningForPlatform(id, kg),
          wheelSetup,
        })),
      ),
    );
    tunings.push({ ...getDefaultTuningForPlatform('fox38', 115), airPsi: 50, volumeTokens: 0 });
    tunings.push({ ...getDefaultTuningForPlatform('floatX2', 54), airPsi: 300, volumeTokens: 4 });
    for (const tuning of tunings) {
      const { slab } = runTrailSimulation(tuning, { scenarioId: 'bigDrop', riderSpeed_mps: 7.5 });
      expect(Math.abs(slab.sprungAccG[0]!), JSON.stringify(tuning)).toBeLessThan(1e-4);
    }
  });

  it('returns to static sag after Big Drop, so resting packing is zero on air and coil', () => {
    for (const id of PLATFORMS) {
      const { slab, staticSag } = runTrailSimulation(getDefaultTuningForPlatform(id, 75), {
        scenarioId: 'bigDrop',
        riderSpeed_mps: 7.5,
      });
      const restPacking = computeRunKpis(
        slab,
        staticSag,
        SUSPENSION_MODELS[id].maxStroke_m,
        [[7, 8]],
      ).packingDriftPct;
      expect(Math.abs(restPacking), id).toBeLessThan(0.1);
    }
  });

  it('settles at static sag after a Live Drop', () => {
    for (const id of PLATFORMS) {
      const stepper = new LiveSimulationStepper('liveDrop', getDefaultTuningForPlatform(id, 75));
      for (let i = 0; i < 160; i++) stepper.advance(0.05);
      const offsetPct = stepper.getLatestSample().strokePct - stepper.getStaticSag().staticSagPct;
      expect(Math.abs(offsetPct), id).toBeLessThan(0.2);
    }
  });
});

describe('ISS-010 — peak and RMS g come from every integration step', () => {
  for (const id of PLATFORMS) {
    it(`${id}: matches a dense 16 kHz trace and ignores the output sample rate`, () => {
      const tuning = getDefaultTuningForPlatform(id, 75);
      const trail = { scenarioId: 'squareEdgeHits', riderSpeed_mps: 12 } as const;
      const run = runTrailSimulation(tuning, trail);
      const sparse = runTrailSimulation(tuning, trail, { sampleRate_Hz: 50 });
      expect(sparse.kpis.peakChassisAccG).toBe(run.kpis.peakChassisAccG);
      expect(sparse.kpis.rmsChassisAccG).toBe(run.kpis.rmsChassisAccG);

      // Reference statistics taken directly from a full-rate trace, independent of the accumulators
      const dense = runTrailSimulation(tuning, trail, {
        baseDt_s: 1 / 16000,
        sampleRate_Hz: 16000,
        disableAdaptiveSubstepping: true,
      }).slab;
      let peak = 0;
      let sumSq = 0;
      for (const g of dense.sprungAccG) {
        peak = Math.max(peak, Math.abs(g));
        sumSq += g * g;
      }
      const rms = Math.sqrt(sumSq / dense.sampleCount);
      expect(Math.abs(run.kpis.peakChassisAccG / peak - 1)).toBeLessThan(0.01);
      expect(Math.abs(run.kpis.rmsChassisAccG / rms - 1)).toBeLessThan(0.01);
    });
  }
});

describe('ISS-011 / ISS-037 — mixedEnduro is a fixed course in distance', () => {
  it('has the same elevation and berm load at a given distance for every rider speed', () => {
    for (let d = 0; d <= 90; d += 0.05) {
      const ref = sampleTerrain('mixedEnduro', d / 7.5, 7.5, 'front');
      for (const v of [2, 15]) {
        const s = sampleTerrain('mixedEnduro', d / v, v, 'front');
        expect(s.elevation_m).toBeCloseTo(ref.elevation_m, 9);
        expect(s.externalG).toBeCloseTo(ref.externalG, 9);
        expect(s.velocity_mps / v).toBeCloseTo(ref.velocity_mps / 7.5, 9);
      }
    }
  });

  it('moves hit windows with speed and changes the run KPIs', () => {
    const tuning = getDefaultTuningForPlatform('fox38', 75);
    expect(getScenarioHitWindows('mixedEnduro', 15)[0]![0]).toBeCloseTo(0.5, 9);
    const runs = [2, 7.5, 15].map((riderSpeed_mps) =>
      runTrailSimulation(tuning, { scenarioId: 'mixedEnduro', riderSpeed_mps }),
    );
    const kpis = runs.map((r) => r.kpis);
    // The 1.2 m drop sets the whole-run peak at both higher speeds, so compare the root garden
    const roots = [7.5, 15].map((v, i) => {
      const [start_s, end_s] = getScenarioHitWindows('mixedEnduro', v)[1]!;
      const { time_s, strokePct, sprungAccG } = runs[i + 1]!.slab;
      const inRoots = (_: number, k: number) => time_s[k]! >= start_s && time_s[k]! <= end_s;
      return {
        peakPct: Math.max(...strokePct.filter(inRoots)),
        peakG: Math.max(...sprungAccG.filter(inRoots).map(Math.abs)),
      };
    });
    expect(kpis[1]!.peakTravelPct - kpis[0]!.peakTravelPct).toBeGreaterThan(1);
    expect(roots[1]!.peakPct - roots[0]!.peakPct).toBeGreaterThan(1);
    expect(roots[1]!.peakG).toBeGreaterThan(1.2 * roots[0]!.peakG);
  });

  it('approaches the 1.2 m drop on a flat deck and only leaves the ground at the 9.0 s lip', () => {
    const at = (t_s: number) => sampleTerrain('mixedEnduro', t_s, 7.5, 'front').elevation_m;
    for (let t = 8.0; t < 8.99; t += 0.005) expect(at(t)).toBeCloseTo(1.2, 9);
    for (let t = 9.02; t <= 12; t += 0.01) expect(at(t)).toBeCloseTo(0, 9);

    for (const id of PLATFORMS) {
      const { slab } = runTrailSimulation(getDefaultTuningForPlatform(id, 75), {
        scenarioId: 'mixedEnduro',
        riderSpeed_mps: 7.5,
      });
      // First liftoff after the last root (d = 58.5 m, 7.8 s) has been ridden out
      const i = slab.time_s.findIndex((t, k) => t > 8.3 && slab.tyreForce_N[k]! <= 1e-3);
      expect(slab.time_s[i]!, id).toBeGreaterThan(8.99);
      expect(slab.time_s[i]!, id).toBeLessThan(9.05);
    }
  });
});

describe('ISS-036 / ISS-052 — scenarios reproduce the §2.3 characteristics', () => {
  const run = (
    [platformId, variantId]: (typeof ALL_VARIANTS)[number],
    scenarioId: TrailScenarioId,
    wheelSetup: '29er' | 'mullet' = '29er',
    dials: Partial<SuspensionTuningParams> = {},
  ) =>
    runTrailSimulation(
      { ...getDefaultTuningForPlatform(platformId, 75, variantId), wheelSetup, ...dials },
      { scenarioId, riderSpeed_mps: 7.5 },
    );
  const maxOver = (from_m: number, to_m: number, id: TrailScenarioId) => {
    let peak = -Infinity;
    for (let d = from_m; d <= to_m; d += 0.001) {
      peak = Math.max(peak, evaluateRawTerrainElevation_m(id, d));
    }
    return peak;
  };

  /**
   * Peak shaft speed [m/s] over each edge of Square-Edge Hits, then of the Mixed Enduro roots, on the
   * single-end model. The old 2.0-4.2 (fork) and 0.8-1.6 (shock) window was what the tuned edge
   * rounding was fitted to; true steps go past it (#92).
   */
  const EDGE_SPEEDS_MPS: Record<string, Record<'29er' | 'mullet', readonly number[]>> = {
    gripX2: {
      '29er': [2.76, 3.82, 4.90, 2.71, 3.65, 4.56],
      mullet: [2.76, 3.82, 4.90, 2.71, 3.65, 4.56],
    },
    grip2: {
      '29er': [2.91, 4.04, 5.19, 2.87, 3.87, 4.82],
      mullet: [2.91, 4.04, 5.19, 2.87, 3.86, 4.82],
    },
    floatX2TwinTube: {
      '29er': [1.28, 1.79, 2.33, 1.28, 1.73, 2.18],
      mullet: [1.31, 1.84, 2.4, 1.31, 1.78, 2.24],
    },
    rc2t: {
      '29er': [1.32, 1.86, 2.41, 1.31, 1.79, 2.25],
      mullet: [1.34, 1.91, 2.48, 1.35, 1.84, 2.31],
    },
  };

  /**
   * [CALIBRATED ESTIMATE] Fixed [min, max] peak shaft speed [m/s] for every edge above. It bounds the
   * model's own output so that re-pinning cannot silently accept a large change; it is not a
   * real-ride target (see #114).
   */
  const EDGE_SPEED_BANDS_MPS: Record<string, readonly [number, number]> = {
    gripX2: [2.5, 5.5],
    grip2: [2.5, 5.5],
    floatX2TwinTube: [1.1, 2.7],
    rc2t: [1.1, 2.7],
  };

  for (const variant of ALL_VARIANTS) {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
      it(`${variant.join('/')} ${wheelSetup}: every square edge gives its pinned shaft speed`, () => {
        const expected_mps = [...EDGE_SPEEDS_MPS[variant[1]]![wheelSetup]];
        const [min_mps, max_mps] = EDGE_SPEED_BANDS_MPS[variant[1]]!;
        for (const [scenarioId, edges_m] of [
          ['squareEdgeHits', [5.0, 9.5, 14.5]],
          ['mixedEnduro', [48.0, 53.25, 58.5]],
        ] as const) {
          const { slab } = run(variant, scenarioId, wheelSetup);
          for (const edge_m of edges_m) {
            let peak_mps = 0;
            slab.shaftVel_mps.forEach((v, i) => {
              const d = slab.time_s[i]! * 7.5;
              if (d > edge_m - 0.5 && d < edge_m + 1.5) peak_mps = Math.max(peak_mps, v);
            });
            const pinned_mps = expected_mps.shift()!;
            expect(Math.abs(peak_mps - pinned_mps), `${scenarioId} ${edge_m} m`).toBeLessThan(0.03);
            expect(peak_mps, `${scenarioId} ${edge_m} m`).toBeGreaterThanOrEqual(min_mps);
            expect(peak_mps, `${scenarioId} ${edge_m} m`).toBeLessThanOrEqual(max_mps);
          }
        }
      });
    }

    it(`${variant.join('/')}: Big Drop tops out in the air and lands at about -5.15 m/s`, () => {
      const { slab, kpis } = run(variant, 'bigDrop');
      const landing = slab.tyreForce_N.findIndex(
        (f, i) => slab.time_s[i]! > 0.9 && f > 1e-3 && slab.tyreForce_N[i - 1]! <= 1e-3,
      );
      const vz_mps =
        (slab.sprungZ_m[landing]! - slab.sprungZ_m[landing - 1]!) * slab.sampleRate_Hz;
      expect(Math.abs(vz_mps + 5.15)).toBeLessThan(0.15);
      expect(slab.strokePct[landing - 1]!).toBeLessThan(3.5);
      expect(kpis.airborneTime_s).toBeGreaterThan(0.4);
      expect(kpis.peakTravelPct).toBeGreaterThan(90);
    });

    it(`${variant.join('/')}: Berms / G-Outs load the shaft below 0.18 m/s without leaving the ground`, () => {
      const { slab, kpis, staticSag } = run(variant, 'bermsGOuts');
      expect(Math.max(...slab.shaftVel_mps)).toBeLessThan(0.18);
      expect(kpis.airborneTime_s).toBe(0);
      // Sustained mid-stroke support, not a bottom-out
      expect(kpis.peakTravelPct - staticSag.staticSagPct).toBeGreaterThan(20);
      expect(kpis.peakTravelPct).toBeLessThan(85);
    });

    it(`${variant.join('/')}: Braking Bumps at chatter speeds pack the suspension below sag with LSR closed`, () => {
      const { slab, kpis } = run(variant, 'brakingBumps');
      // Limit lowered from 5 with the owner's approval: the wheel follows a 31 mm path, not 38 mm (#92).
      // Measured with LSR closed, not at stock, with the owner's approval: at measured rebound speeds
      // the stock setting recovers between bumps, which is what a good base setting does (#112, #113)
      const closedLsr = run(variant, 'brakingBumps', '29er', { lsrClicksOut: 0 });
      expect(closedLsr.kpis.packingDriftPct).toBeGreaterThan(4);
      expect(kpis.bottomOutCount).toBe(0);
      expect(Math.max(...slab.shaftVel_mps)).toBeGreaterThan(0.18);
    });
  }

  it('matches the specified obstacle counts, heights and positions', () => {
    const crests: number[] = [];
    const bump = (d: number) => evaluateRawTerrainElevation_m('brakingBumps', d);
    for (let i = 3500; i < 14_500; i++) {
      const d = i / 1000;
      if (bump(d) > bump(d - 0.001) && bump(d) >= bump(d + 0.001)) crests.push(d);
    }
    expect(crests).toHaveLength(18);
    crests.forEach((d, i) => {
      expect(Math.abs(d - (4.275 + 0.55 * i))).toBeLessThan(0.0011);
      expect(bump(d)).toBeCloseTo(0.042, 4);
    });

    for (const [id, edges] of [
      ['squareEdgeHits', [[5.0, 0.055], [9.5, 0.085], [14.5, 0.115]]],
      ['mixedEnduro', [[48.0, 0.055], [53.25, 0.08], [58.5, 0.105]]],
    ] as const) {
      const deck_m = id === 'mixedEnduro' ? 1.2 : 0;
      for (const [edge_m, height_m] of edges) {
        const crest_m = maxOver(edge_m - 0.5, edge_m + 1.5, id) - deck_m;
        expect(crest_m).toBeCloseTo(height_m, 9);
        // The ground is a true step: the wheel radius does the rounding (axlePath.test.ts)
        expect(evaluateRawTerrainElevation_m(id, edge_m - 1e-9) - deck_m).toBeCloseTo(0, 9);
        expect(evaluateRawTerrainElevation_m(id, edge_m) - deck_m).toBeCloseTo(height_m, 9);
      }
    }

    expect(maxOver(0, 60, 'bermsGOuts')).toBeCloseTo(0.25, 6);
    for (const mid_s of [1.9, 5.1]) {
      const g = (t_s: number) => sampleTerrain('bermsGOuts', t_s, 7.5, 'front').externalG;
      expect(g(mid_s)).toBeCloseTo(1.35, 9);
      expect(g(mid_s - 0.7)).toBeCloseTo(0, 9);
      expect(g(mid_s + 0.7)).toBeCloseTo(0, 9);
    }
  });
});
