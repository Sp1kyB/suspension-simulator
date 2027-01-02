import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHASSIS_CHANNEL_COUNT,
  type BikeSetupTuning,
  type ChassisSampleCursor,
  type DamperVariantId,
  type SuspensionPlatformId,
  type TelemetrySampleCursor,
  type TrailScenarioId,
  type WheelSetupId,
} from '../../src/types/contracts';
import { getFrameGeometry } from '../../src/physics/constants/frameGeometry';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  FullBikeSolver,
  allocateChassisSlab,
  allocateTelemetrySlab,
  runFullBikeTrailSimulation,
  runTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';
import * as scenarios from '../../src/physics/tracks/scenarios';
import {
  CORNER_RIDER_MASSES_KG,
  CORNER_WHEEL_SETUPS,
  buildDialCorners,
} from '../helpers/dialCorners';

const ALL_SCENARIOS: readonly TrailScenarioId[] = [
  'brakingBumps',
  'squareEdgeHits',
  'bigDrop',
  'bermsGOuts',
  'mixedEnduro',
  'rockGarden',
  'slopedDrop',
  'jumpLine',
];

function createBikeSetup(
  rearPlatformId: 'floatX2' | 'superDeluxeCoil' = 'floatX2',
  riderMass_kg = 75,
  wheelSetup: WheelSetupId = '29er',
  frontVariantId: DamperVariantId = 'gripX2',
): BikeSetupTuning {
  const rearVariantId: DamperVariantId =
    rearPlatformId === 'floatX2' ? 'floatX2TwinTube' : 'rc2t';
  return {
    front: {
      ...getDefaultTuningForPlatform('fox38', riderMass_kg, frontVariantId),
      wheelSetup,
    },
    rear: {
      ...getDefaultTuningForPlatform(rearPlatformId, riderMass_kg, rearVariantId),
      wheelSetup,
    },
  };
}

function createEmptyTelemetryCursor(): TelemetrySampleCursor {
  return {
    time_s: 0,
    stroke_m: 0,
    strokePct: 0,
    shaftVel_mps: 0,
    wheelTravel_m: 0,
    terrainZ_m: 0,
    sprungZ_m: 0,
    unsprungZ_m: 0,
    sprungAccG: 0,
    springForce_N: 0,
    dampingForce_N: 0,
    hboForce_N: 0,
    tyreForce_N: 0,
    rockerAngle_rad: 0,
    wheelOmega_radps: 0,
    tyreSlipRatio: 0,
    bottomOutActive: false,
    airborne: false,
  };
}

function createEmptyChassisCursor(): ChassisSampleCursor {
  return {
    time_s: 0,
    frameHeave_m: 0,
    framePitch_rad: 0,
    riderHeave_m: 0,
    riderPitch_rad: 0,
    frameAccG: 0,
    riderAccG: 0,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('FullBikeSolver — Architecture, ChassisSlab & Contracts (M6-02)', () => {
  it('allocates a contiguous 7-channel single-ArrayBuffer ChassisSlab', () => {
    const sampleCount = 128;
    const slab = allocateChassisSlab(sampleCount, 500, 0.254);
    expect(CHASSIS_CHANNEL_COUNT).toBe(7);
    expect(slab.buffer.byteLength).toBe(
      CHASSIS_CHANNEL_COUNT * sampleCount * Float32Array.BYTES_PER_ELEMENT,
    );

    const channels = [
      slab.time_s,
      slab.frameHeave_m,
      slab.framePitch_rad,
      slab.riderHeave_m,
      slab.riderPitch_rad,
      slab.frameAccG,
      slab.riderAccG,
    ];
    channels.forEach((ch, idx) => {
      expect(ch.buffer).toBe(slab.buffer);
      expect(ch.length).toBe(sampleCount);
      expect(ch.byteOffset).toBe(idx * sampleCount * Float32Array.BYTES_PER_ELEMENT);
    });
  });

  it('derives exact 29er and mullet axle offsets, wheelbase, sprung CG and inertia', () => {
    const solver29 = new FullBikeSolver(createBikeSetup('floatX2', 75, '29er'), {
      riderEnabled: false,
    });
    expect(solver29.dof).toBe(6);
    expect(solver29.rearAxleX_m).toBeCloseTo(-0.44, 9);
    expect(solver29.frontAxleX_m).toBeCloseTo(0.826, 9);
    expect(solver29.wheelbase_m).toBeCloseTo(1.266, 9);
    expect(
      solver29.frontSprungMass_kg * solver29.frontCgLever_m +
        solver29.rearSprungMass_kg * solver29.rearCgLever_m,
    ).toBeCloseTo(0, 11);
    expect(solver29.frameInertia_kgm2).toBeCloseTo(
      solver29.totalSprungMass_kg * Math.abs(solver29.frontCgLever_m * solver29.rearCgLever_m),
      11,
    );

    const solverMx = new FullBikeSolver(createBikeSetup('superDeluxeCoil', 75, 'mullet'), {
      riderEnabled: false,
    });
    const geomMx = getFrameGeometry('mullet');
    expect(solverMx.rearAxleX_m).toBeCloseTo(-0.435, 9);
    expect(solverMx.frontAxleX_m).toBeCloseTo(0.834, 9);
    expect(solverMx.wheelbase_m).toBeCloseTo(1.269, 9);
    expect(solverMx.rearAxleX_m).toBeCloseTo(geomMx.pAxle0.x * 1e-3, 12);
    expect(solverMx.frontAxleX_m).toBeCloseTo(
      (geomMx.pAxle0.x + geomMx.wheelbase_mm) * 1e-3,
      12,
    );
  });

  it('rejects mismatched or inverted front/rear setups', () => {
    const valid = createBikeSetup('floatX2', 75, '29er');
    expect(
      () => new FullBikeSolver({ front: valid.rear, rear: valid.rear }),
    ).toThrow(/front platform/);
    expect(
      () => new FullBikeSolver({ front: valid.front, rear: valid.front }),
    ).toThrow(/rear platform/);
    expect(
      () =>
        new FullBikeSolver({
          front: valid.front,
          rear: { ...valid.rear, wheelSetup: 'mullet' },
        }),
    ).toThrow(/wheelSetup/);
    expect(
      () =>
        new FullBikeSolver({
          front: valid.front,
          rear: { ...valid.rear, riderMass_kg: 80 },
        }),
    ).toThrow(/riderMass_kg/);
    expect(
      () =>
        new FullBikeSolver({
          front: valid.front,
          rear: { ...valid.rear, rigMode: 'directBench' },
        }),
    ).toThrow(/rigMode/);
  });

  it('keeps rider states at 0 and sets riderAccG === frameAccG when rider is locked', () => {
    const setup = createBikeSetup('floatX2', 75, '29er');
    const res = runFullBikeTrailSimulation(
      setup,
      {
        scenarioId: 'mixedEnduro',
        riderSpeed_mps: 7.5,
      },
      { riderEnabled: false },
    );
    for (let i = 0; i < res.chassis.sampleCount; i++) {
      expect(res.chassis.riderHeave_m[i]).toBe(0);
      expect(res.chassis.riderPitch_rad[i]).toBe(0);
      expect(res.chassis.riderAccG[i]).toBe(res.chassis.frameAccG[i]);
    }
    expect(res.riderKpis.peakRiderAccG).toBeGreaterThan(0.5);
    expect(res.riderKpis.rmsRiderAccG).toBeGreaterThan(0.1);
  });

  it('integrates without allocating kinematics objects and patches setup in-place', () => {
    const setup = createBikeSetup('floatX2', 75, '29er');
    const trail = { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 } as const;
    const solver = new FullBikeSolver(setup, { trailConfig: trail });
    const frontAlloc = vi.spyOn(solver.frontKinematics, 'solveFromWheelCompression');
    const rearAlloc = vi.spyOn(solver.rearKinematics, 'solveFromWheelCompression');

    for (let i = 0; i < 120; i++) {
      solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
    }
    expect(frontAlloc).not.toHaveBeenCalled();
    expect(rearAlloc).not.toHaveBeenCalled();

    const stateBefore = Float64Array.from(solver.getState());
    const coilMulletSetup = createBikeSetup('superDeluxeCoil', 82, 'mullet');
    solver.patchSetup(coilMulletSetup);
    expect(Array.from(solver.getState())).toEqual(Array.from(stateBefore));
    expect(solver.wheelSetup).toBe('mullet');
    expect(solver.rearShaftPort.platformId).toBe('superDeluxeCoil');

    // Step forward cleanly after hot-patching rear shock platform & wheel setup
    solver.stepRK4(solver.getTime_s(), BASE_PHYSICS_DT_S);
    const cursor = createEmptyTelemetryCursor();
    const chassis = createEmptyChassisCursor();
    solver.writeTelemetrySample(cursor);
    solver.writeChassisSample(chassis);
    expect(Number.isFinite(cursor.stroke_m)).toBe(true);
    expect(Number.isFinite(chassis.frameAccG)).toBe(true);
  });

  it('fails loudly across all telemetry writers on any non-finite state slot (ISS-039)', () => {
    const setup = createBikeSetup('floatX2', 75, '29er');
    const solver = new FullBikeSolver(setup, { terrainMode: 'flatZero' });
    const cursor = createEmptyTelemetryCursor();
    const chassisCursor = createEmptyChassisCursor();
    const endSlab = allocateTelemetrySlab(1, 500, 0);
    const chassisSlab = allocateChassisSlab(1, 500, 0);

    for (let slot = 0; slot < 12; slot++) {
      const bad = new Float64Array(12);
      bad[slot] = slot % 2 === 0 ? Number.NaN : Number.POSITIVE_INFINITY;
      solver.setState(bad, 0);
      expect(() => solver.writeTelemetrySample(cursor)).toThrow(/Non-finite/);
      expect(() => solver.writeEndTelemetrySample('rear', cursor)).toThrow(/Non-finite/);
      expect(() => solver.writeEndIntoSlab('front', endSlab, 0)).toThrow(/Non-finite/);
      expect(() => solver.writeChassisSample(chassisCursor)).toThrow(/Non-finite/);
      expect(() => solver.writeChassisIntoSlab(chassisSlab, 0)).toThrow(/Non-finite/);
    }
  });
});

describe('Gate 4 #1 — Matches QuarterBikeSolver within 0.1% of travel (rider locked, rear delay off, DI = 1.0)', () => {
  const rearPlatforms = ['floatX2', 'superDeluxeCoil'] as const;
  const wheelSetups: readonly WheelSetupId[] = ['29er', 'mullet'];

  for (const rearPlatformId of rearPlatforms) {
    for (const wheelSetup of wheelSetups) {
      for (const scenarioId of ALL_SCENARIOS) {
        it(`${wheelSetup} fox38 + ${rearPlatformId} on ${scenarioId}: fork & shock peak + time-series within 0.1% of travel`, () => {
          const setup = createBikeSetup(
            rearPlatformId,
            75,
            wheelSetup,
            rearPlatformId === 'floatX2' ? 'gripX2' : 'grip2',
          );
          const trail = { scenarioId, riderSpeed_mps: 7.5 } as const;

          const full = runFullBikeTrailSimulation(setup, trail, {
            riderEnabled: false,
            disableRearDelay: true,
            dynamicIndex: 1.0,
            singleEndBrakingLoad: true, // the single-end model has no contact-patch forces (#91)
            stepImpactEnabled: false, // nor a wheel that can be pushed back (F-06)
            dynamicHeadAngleEnabled: false, // nor pitch (F-08)
          });
          const qFront = runTrailSimulation(setup.front, trail);
          const qRear = runTrailSimulation(setup.rear, trail);

          expect(
            Math.abs(full.ends.front.kpis.peakTravelPct - qFront.kpis.peakTravelPct),
          ).toBeLessThan(0.1);
          expect(
            Math.abs(full.ends.rear.kpis.peakTravelPct - qRear.kpis.peakTravelPct),
          ).toBeLessThan(0.1);

          let maxFrontSeriesDiffPct = 0;
          let maxRearSeriesDiffPct = 0;
          for (let i = 0; i < qFront.slab.sampleCount; i++) {
            maxFrontSeriesDiffPct = Math.max(
              maxFrontSeriesDiffPct,
              Math.abs(full.ends.front.slab.strokePct[i]! - qFront.slab.strokePct[i]!),
            );
            maxRearSeriesDiffPct = Math.max(
              maxRearSeriesDiffPct,
              Math.abs(full.ends.rear.slab.strokePct[i]! - qRear.slab.strokePct[i]!),
            );
          }

          expect(maxFrontSeriesDiffPct).toBeLessThan(0.1);
          expect(maxRearSeriesDiffPct).toBeLessThan(0.1);
        });
      }
    }
  }

  it('decouples to Float32 rounding precision (< 1e-4% travel) at uniform 4 kHz timestep', () => {
    const setup = createBikeSetup('floatX2', 75, '29er');
    const trail = { scenarioId: 'mixedEnduro', riderSpeed_mps: 7.5 } as const;
    const full = runFullBikeTrailSimulation(setup, trail, {
      riderEnabled: false,
      baseDt_s: 0.00025,
      disableAdaptiveSubstepping: true,
      disableRearDelay: true,
      dynamicIndex: 1.0,
      stepImpactEnabled: false,
      dynamicHeadAngleEnabled: false,
    });
    const qFront = runTrailSimulation(setup.front, trail, {
      baseDt_s: 0.00025,
      disableAdaptiveSubstepping: true,
    });
    const qRear = runTrailSimulation(setup.rear, trail, {
      baseDt_s: 0.00025,
      disableAdaptiveSubstepping: true,
    });

    for (let i = 0; i < qFront.slab.sampleCount; i++) {
      expect(
        Math.abs(full.ends.front.slab.strokePct[i]! - qFront.slab.strokePct[i]!),
      ).toBeLessThan(1e-4);
      expect(
        Math.abs(full.ends.rear.slab.strokePct[i]! - qRear.slab.strokePct[i]!),
      ).toBeLessThan(1e-4);
    }
  });
});

describe('Gate 4 #3 — Static Sag Settling on Flat Ground (< 0.1% of travel)', () => {
  for (const rearPlatformId of ['floatX2', 'superDeluxeCoil'] as const) {
    for (const wheelSetup of CORNER_WHEEL_SETUPS) {
      for (const riderMass_kg of CORNER_RIDER_MASSES_KG) {
        it(`${wheelSetup} ${rearPlatformId} (${riderMass_kg} kg): holds static sag and settles from heave+pitch disturbance within 0.1% of travel`, () => {
          const setup = createBikeSetup(rearPlatformId, riderMass_kg, wheelSetup);
          const frontSag = solveStaticSag(setup.front);
          const rearSag = solveStaticSag(setup.rear);

          // 1. Holds equilibrium without drift
          const solver = new FullBikeSolver(setup, {
            terrainMode: 'flatZero',
            dynamicIndex: 0.8,
          });
          solver.initializeAtStaticEquilibrium(frontSag, rearSag, 0);
          for (let step = 0; step < 2000; step++) {
            solver.stepRK4(step * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
          }

          const frontSample = createEmptyTelemetryCursor();
          const rearSample = createEmptyTelemetryCursor();
          const chassisSample = createEmptyChassisCursor();
          solver.writeEndTelemetrySample('front', frontSample);
          solver.writeEndTelemetrySample('rear', rearSample);
          solver.writeChassisSample(chassisSample);

          expect(Math.abs(frontSample.strokePct - frontSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(rearSample.strokePct - rearSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(chassisSample.framePitch_rad)).toBeLessThan(1e-4);

          // 2. Settles back to solveStaticSag after an airborne drop / pitch+heave disturbance
          solver.initializeForDrop(0.6, 0);
          // 12 s: unstretched friction (#158) lets a 115 kg fork creep the last millimetre with a ~3 s
          // time constant. A 64 kHz run creeps the same, so this is the model and not step error.
          const settleSteps = 12_000;
          for (let step = 0; step < settleSteps; step++) {
            solver.stepRK4(step * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
          }
          solver.writeEndTelemetrySample('front', frontSample);
          solver.writeEndTelemetrySample('rear', rearSample);
          solver.writeChassisSample(chassisSample);

          expect(Math.abs(frontSample.strokePct - frontSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(rearSample.strokePct - rearSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(chassisSample.framePitch_rad)).toBeLessThan(1e-3);
        });
      }
    }
  }
});

describe('Rear Terrain Delay & Pitch Coupling (tau = L_wb / v)', () => {
  it('delays rear terrain, but not the whole-bike G-load (#161), by L_wb / v (clamped at 0 for t < tau) on 29er and mullet', () => {
    for (const wheelSetup of CORNER_WHEEL_SETUPS) {
      const setup = createBikeSetup('floatX2', 75, wheelSetup);
      const speed_mps = 7.5;
      const trail = { scenarioId: 'squareEdgeHits', riderSpeed_mps: speed_mps } as const;
      const geom = getFrameGeometry(wheelSetup);
      const expectedTau_s = (geom.wheelbase_mm * 1e-3) / speed_mps;

      const solver = new FullBikeSolver(setup, { terrainMode: 'trail', trailConfig: trail });
      expect(solver.getRearDelay_s()).toBeCloseTo(expectedTau_s, 12);

      const res = runFullBikeTrailSimulation(setup, trail);
      const frontSlab = res.ends.front.slab;
      const rearSlab = res.ends.rear.slab;

      // Before t = tau, rear terrain stays at t = 0 flat elevation (0 m)
      for (let i = 0; i < rearSlab.sampleCount; i++) {
        const t_s = rearSlab.time_s[i]!;
        if (t_s < expectedTau_s) {
          expect(rearSlab.terrainZ_m[i]).toBe(0);
        }
        // Verify rear terrain matches sampleTerrainInto at max(0, t - tau)
        const expectedRear = { elevation_m: 0, velocity_mps: 0, externalG: 0 };
        scenarios.sampleTerrainInto(
          trail.scenarioId,
          Math.max(0, t_s - expectedTau_s),
          speed_mps,
          'rear',
          wheelSetup,
          expectedRear,
        );
        expect(Math.abs(rearSlab.terrainZ_m[i]! - expectedRear.elevation_m)).toBeLessThan(1e-6);
      }

      // First square-edge hit at d = 5.0 m (t = 0.667 s) lifts front wheel before rear -> positive nose-up pitch
      let peakNoseUpPitch_rad = 0;
      for (let i = 0; i < res.chassis.sampleCount; i++) {
        if (frontSlab.time_s[i]! > 0.6 && frontSlab.time_s[i]! < 0.85) {
          peakNoseUpPitch_rad = Math.max(peakNoseUpPitch_rad, res.chassis.framePitch_rad[i]!);
        }
      }
      expect(peakNoseUpPitch_rad).toBeGreaterThan(0.015);
    }
  });

  it('never passes negative timestamps into sampleTerrainInto when t < L_wb / v', () => {
    const spy = vi.spyOn(scenarios, 'sampleTerrainInto');
    const setup = createBikeSetup('floatX2', 75, '29er');
    runFullBikeTrailSimulation(setup, { scenarioId: 'bigDrop', riderSpeed_mps: 5.0 });
    expect(spy.mock.calls.length).toBeGreaterThan(100);
    for (const call of spy.mock.calls) {
      expect(call[1]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Gate 4 #4 — Extreme Opposite Front/Rear Dials on 2.0 m Flat Drop (Gate 1 Stability Limits)', () => {
  const DROP_HEIGHT_M = 2.0;
  const T_IMPACT_S = Math.sqrt((2 * DROP_HEIGHT_M) / GRAVITY_MPS2);
  const DROP_DURATION_S = 1.6;
  const MAX_POST_IMPACT_ENERGY_RISE_J = 0.01;

  const PAIRS: readonly (readonly [
    readonly [SuspensionPlatformId, DamperVariantId],
    readonly [SuspensionPlatformId, DamperVariantId],
  ])[] = [
    [
      ['fox38', 'grip2'],
      ['floatX2', 'floatX2TwinTube'],
    ],
    [
      ['fox38', 'gripX2'],
      ['floatX2', 'floatX2TwinTube'],
    ],
    [
      ['fox38', 'gripX2'],
      ['superDeluxeCoil', 'rc2t'],
    ],
  ];

  function checkFullBikeDrop(setup: BikeSetupTuning, dynamicIndex: number): string[] {
    const solver = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      dynamicIndex,
    });
    solver.initializeForDrop(DROP_HEIGHT_M, 0);

    const frontMaxAllowed_m = SUSPENSION_MODELS[setup.front.platformId].maxStroke_m + 0.002;
    const rearMaxAllowed_m = SUSPENSION_MODELS[setup.rear.platformId].maxStroke_m + 0.002;

    let minFrontStroke_m = Infinity;
    let maxFrontStroke_m = -Infinity;
    let minRearStroke_m = Infinity;
    let maxRearStroke_m = -Infinity;
    let minEnergy_J = Infinity;
    let maxEnergyRise_J = 0;

    const frontCursor = createEmptyTelemetryCursor();
    const rearCursor = createEmptyTelemetryCursor();
    const steps = Math.round(DROP_DURATION_S / BASE_PHYSICS_DT_S);

    for (let step = 0; step < steps; step++) {
      const t_s = step * BASE_PHYSICS_DT_S;
      solver.stepRK4(t_s, BASE_PHYSICS_DT_S);

      const st = solver.getState();
      for (let j = 0; j < st.length; j++) {
        if (!Number.isFinite(st[j]!)) {
          return [`non-finite state[${j}] at t=${t_s.toFixed(3)}s`];
        }
      }

      solver.writeEndTelemetrySample('front', frontCursor);
      solver.writeEndTelemetrySample('rear', rearCursor);

      minFrontStroke_m = Math.min(minFrontStroke_m, frontCursor.stroke_m);
      maxFrontStroke_m = Math.max(maxFrontStroke_m, frontCursor.stroke_m);
      minRearStroke_m = Math.min(minRearStroke_m, rearCursor.stroke_m);
      maxRearStroke_m = Math.max(maxRearStroke_m, rearCursor.stroke_m);

      if (solver.getTime_s() >= T_IMPACT_S - 0.002) {
        const energy_J = solver.computeMechanicalEnergy_J(0, 0);
        if (!Number.isFinite(energy_J)) {
          return [`non-finite energy at t=${t_s.toFixed(3)}s`];
        }
        maxEnergyRise_J = Math.max(maxEnergyRise_J, energy_J - minEnergy_J);
        minEnergy_J = Math.min(minEnergy_J, energy_J);
      }
    }

    const violations: string[] = [];
    if (minFrontStroke_m < -0.005) {
      violations.push(`front minStroke=${(minFrontStroke_m * 1000).toFixed(3)} mm < -5 mm`);
    }
    if (maxFrontStroke_m > frontMaxAllowed_m) {
      violations.push(
        `front maxStroke=${(maxFrontStroke_m * 1000).toFixed(3)} mm > ${(frontMaxAllowed_m * 1000).toFixed(3)} mm`,
      );
    }
    if (minRearStroke_m < -0.005) {
      violations.push(`rear minStroke=${(minRearStroke_m * 1000).toFixed(3)} mm < -5 mm`);
    }
    if (maxRearStroke_m > rearMaxAllowed_m) {
      violations.push(
        `rear maxStroke=${(maxRearStroke_m * 1000).toFixed(3)} mm > ${(rearMaxAllowed_m * 1000).toFixed(3)} mm`,
      );
    }
    if (maxEnergyRise_J >= MAX_POST_IMPACT_ENERGY_RISE_J) {
      violations.push(`post-impact energy rose by ${maxEnergyRise_J.toExponential(2)} J`);
    }
    return violations;
  }

  for (const [[frontPlat, frontVar], [rearPlat, rearVar]] of PAIRS) {
    it(`${frontPlat}/${frontVar} + ${rearPlat}/${rearVar}: all 64 opposite-extreme dial corners x 54/75/115 kg x 29er/mullet pass 2.0 m drop`, () => {
      const frontCorners = buildDialCorners(frontPlat, frontVar);
      const rearCorners = buildDialCorners(rearPlat, rearVar);
      expect(frontCorners.length).toBe(64 * CORNER_RIDER_MASSES_KG.length * CORNER_WHEEL_SETUPS.length);
      expect(rearCorners.length).toBe(frontCorners.length);

      const violations: string[] = [];
      // Within each 64-corner block (per wheelSetup and riderMass_kg), index (63 - k) is the exact
      // opposite 0%/100% extreme on every spring, compression, rebound, and HSR/HBO dial.
      for (let blockStart = 0; blockStart < frontCorners.length; blockStart += 64) {
        for (let k = 0; k < 64; k++) {
          const front = frontCorners[blockStart + k]!;
          const rear = rearCorners[blockStart + (63 - k)]!;
          const setup: BikeSetupTuning = { front, rear };
          // Alternate dynamicIndex between 1.0 and pitch-coupled 0.75 across corners
          const di = k % 2 === 0 ? 1.0 : 0.75;
          try {
            const found = checkFullBikeDrop(setup, di);
            for (const v of found) {
              violations.push(`block=${blockStart} k=${k} di=${di}: ${v}`);
            }
          } catch (err) {
            violations.push(`block=${blockStart} k=${k} di=${di}: ${String(err)}`);
          }
        }
      }

      expect(violations).toEqual([]);
    }, 60_000);
  }
});
