import { describe, expect, it } from 'vitest';
import { TRAIL_SCENARIOS } from '../../src/physics/constants/oemSpecs';
import { computeRunKpis } from '../../src/physics/kpi/computeKpis';
import {
  getScenarioHitWindows,
  sampleTerrain,
} from '../../src/physics/tracks/scenarios';
import {
  TELEMETRY_CHANNEL_COUNT,
  type StaticSagResult,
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
