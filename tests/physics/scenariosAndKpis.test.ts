import { describe, expect, it } from 'vitest';
import {
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { computeRunKpis } from '../../src/physics/kpi/computeKpis';
import { LiveSimulationStepper, runTrailSimulation } from '../../src/physics/solvers';
import {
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
  };
}

describe('M2-05: Trail Scenarios & Contact-Patch Filter', () => {
  const allScenarios: TrailScenarioId[] = [
    'brakingBumps',
    'squareEdgeHits',
    'bigDrop',
    'bermsGOuts',
    'mixedEnduro',
  ];

  it('produces finite elevation, velocity, and external G across full duration for all 5 scenarios', () => {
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

  it('applies per-setup rear contact-patch length (65 mm 29er vs 63 mm mullet)', () => {
    // Shorter 63 mm mullet rear contact patch yields higher peak vertical velocity over square-edge onset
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
    const kpis = [2, 7.5, 15].map(
      (riderSpeed_mps) =>
        runTrailSimulation(tuning, { scenarioId: 'mixedEnduro', riderSpeed_mps }).kpis,
    );
    expect(kpis[1]!.peakTravelPct - kpis[0]!.peakTravelPct).toBeGreaterThan(1);
    expect(kpis[2]!.peakTravelPct - kpis[1]!.peakTravelPct).toBeGreaterThan(1);
    expect(kpis[2]!.peakChassisAccG).toBeGreaterThan(1.2 * kpis[1]!.peakChassisAccG);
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
