/// <reference types="vite/client" />

import { describe, expect, it } from 'vitest';
import rawHalfSource from '../../docs/audits/physics-review-scripts/half.mjs?raw';
import type {
  BikeSetupTuning,
  ChassisSampleCursor,
  DamperVariantId,
  TelemetrySampleCursor,
  TrailScenarioId,
  WheelSetupId,
} from '../../src/types/contracts';
import * as entryPhysics from '../../docs/audits/physics-review-scripts/entry';
import {
  computeRiderBodyParams,
  computeUnloadedRiderPose,
  createMutableRiderForces,
  evaluateRiderForcesInto,
  evaluateRiderPotentialEnergy,
} from '../../src/physics/components';
import {
  FRAME_CG_X_M,
  FRAME_PITCH_INERTIA_KGM2,
  GLOBAL_CHASSIS_SPEC,
  GRAVITY_MPS2,
  RIDER_ARM_SHARE,
  RIDER_BAR_X_M,
  RIDER_DAMPING_RATIO,
  RIDER_LEG_SHARE,
  RIDER_NATURAL_FREQ_HZ,
  RIDER_PEDAL_X_M,
  RIDER_REF_INERTIA_KGM2,
  RIDER_REF_MASS_KG,
  RIDER_SPRUNG_MASS_FRACTION,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  computeSprungMass_kg,
  getDefaultTuningForPlatform,
  recommendAirPsiForRider,
  recommendCoilRateForRider,
  recommendReboundClicksOut,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  FullBikeSolver,
  runFullBikeTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';

interface HalfMjsRunResult {
  readonly t: number[];
  readonly sF: number[];
  readonly sR: number[];
  readonly vF: number[];
  readonly vR: number[];
  readonly aF: number[];
  readonly aR: number[];
  readonly ar: number[];
  readonly th: number[];
  readonly pk: { readonly aF: number; readonly aR: number; readonly ar: number };
}

interface HalfMjsModule {
  run(opts: {
    front: BikeSetupTuning['front'];
    rear: BikeSetupTuning['rear'];
    scenario: TrailScenarioId;
    v?: number;
    DI?: number | null;
    rider?: ReturnType<HalfMjsModule['riderNom']> | null;
    dur: number;
    h?: number;
    lag?: boolean;
    rate?: number;
  }): HalfMjsRunResult;
  riderNom(
    fz?: number,
    zeta?: number,
    If?: number,
    Ir?: number,
  ): {
    m: number;
    xf: number;
    If: number;
    Ir: number;
    xh: number;
    kl: number;
    cl: number;
    ka: number;
    ca: number;
  };
  max(arr: readonly number[]): number;
  min(arr: readonly number[]): number;
}

/**
 * Dynamically load unmodified `docs/audits/physics-review-scripts/half.mjs` and inject
 * `entry.ts` exports in place of `./phys.mjs` so no temporary bundle file is written to disk.
 */
function loadHalfReferenceModel(): HalfMjsModule {
  const executableBody = rawHalfSource
    .replace(/import\s+\*\s+as\s+P\s+from\s+['"]\.\/phys\.mjs['"];?/, '')
    .replace(/export\s+function\s+/g, 'function ')
    .replace(/export\s+const\s+/g, 'const ')
    .replace(/export\s*\{\s*P\s*\};?/, 'return { run, riderNom, max, min };');

  const factory = new Function('P', executableBody) as (
    p: typeof entryPhysics,
  ) => HalfMjsModule;
  return factory(entryPhysics);
}

function createBikeSetup(
  rearPlatformId: 'floatX2' | 'superDeluxeCoil' = 'floatX2',
  riderMass_kg = 75,
  wheelSetup: WheelSetupId = '29er',
  frontVariantId: DamperVariantId = 'gripX2',
  scaleForRiderWeight = false,
): BikeSetupTuning {
  const rearVariantId: DamperVariantId =
    rearPlatformId === 'floatX2' ? 'floatX2TwinTube' : 'rc2t';
  const frontBase = getDefaultTuningForPlatform('fox38', riderMass_kg, frontVariantId);
  const rearBase = getDefaultTuningForPlatform(rearPlatformId, riderMass_kg, rearVariantId);

  if (!scaleForRiderWeight) {
    return {
      front: { ...frontBase, wheelSetup },
      rear: { ...rearBase, wheelSetup },
    };
  }

  return {
    front: {
      ...frontBase,
      wheelSetup,
      airPsi: recommendAirPsiForRider('fox38', riderMass_kg, wheelSetup),
      lsrClicksOut: recommendReboundClicksOut('fox38', frontVariantId, riderMass_kg),
    },
    rear: {
      ...rearBase,
      wheelSetup,
      airPsi:
        rearPlatformId === 'floatX2'
          ? recommendAirPsiForRider('floatX2', riderMass_kg, wheelSetup)
          : rearBase.airPsi,
      coilRate_lbIn:
        rearPlatformId === 'superDeluxeCoil'
          ? recommendCoilRateForRider(riderMass_kg, wheelSetup)
          : rearBase.coilRate_lbIn,
      lsrClicksOut: recommendReboundClicksOut(rearPlatformId, rearVariantId, riderMass_kg),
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

describe('RiderBody Component & FullBikeSolver Integration (M6-03)', () => {
  it('encodes exact plan §4 [CALIBRATED ESTIMATE] rider & frame constants', () => {
    expect(RIDER_SPRUNG_MASS_FRACTION).toBe(0.943);
    expect(RIDER_REF_MASS_KG).toBe(74.0);
    expect(RIDER_NATURAL_FREQ_HZ).toBe(2.75);
    expect(RIDER_DAMPING_RATIO).toBe(0.37);
    expect(RIDER_LEG_SHARE).toBe(0.85);
    expect(RIDER_ARM_SHARE).toBe(0.15);
    expect(RIDER_LEG_SHARE + RIDER_ARM_SHARE).toBeCloseTo(1.0, 12);
    expect(RIDER_PEDAL_X_M).toBe(0.0);
    expect(RIDER_BAR_X_M).toBe(0.5);
    expect(RIDER_REF_INERTIA_KGM2).toBe(8.0);
    expect(FRAME_CG_X_M).toBe(0.15);
    expect(FRAME_PITCH_INERTIA_KGM2).toBe(0.9);
  });

  it('preserves total sprung mass, combined CG, static limb balance, and m_d < M - 1.0 across 45–120 kg', () => {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
      for (const riderMass_kg of [45, 75, 120] as const) {
        const solver = new FullBikeSolver(createBikeSetup('floatX2', riderMass_kg, wheelSetup));
        expect(solver.riderEnabled).toBe(true);
        const rp = solver.riderBodyParams!;
        expect(rp).not.toBeNull();

        // Mass safety & split conservation
        expect(rp.mD_kg).toBeCloseTo(
          0.943 * (riderMass_kg + GLOBAL_CHASSIS_SPEC.gearMass_kg),
          12,
        );
        expect(rp.mD_kg).toBeLessThan(solver.totalSprungMass_kg - 1.0);
        expect(rp.mB_kg).toBeGreaterThan(8.5);
        expect(rp.mB_kg + rp.mD_kg).toBeCloseTo(solver.totalSprungMass_kg, 12);

        // Combined CG conservation: m_b * x_b + m_d * x_d === M * x_c
        expect(rp.mB_kg * rp.xB_m + rp.mD_kg * rp.xD_m).toBeCloseTo(
          solver.totalSprungMass_kg * solver.sprungCgX_m,
          12,
        );

        // Inertia scaling
        expect(rp.iB_kgm2).toBe(0.9);
        expect(rp.iD_kgm2).toBeCloseTo(8.0 * (rp.mD_kg / 74.0), 12);

        // Static vertical force & pitch moment equilibrium
        expect(rp.fLeg0_N).toBeGreaterThan(0);
        expect(rp.fArm0_N).toBeGreaterThan(0);
        expect(rp.fLeg0_N + rp.fArm0_N).toBeCloseTo(rp.mD_kg * GRAVITY_MPS2, 11);
        expect(rp.bLeg_m * rp.fLeg0_N + rp.bArm_m * rp.fArm0_N).toBeCloseTo(0, 11);

        const forces = createMutableRiderForces();
        evaluateRiderForcesInto(rp, 0, 0, 0, 0, 0, 0, 0, 0, forces);
        expect(forces.fLeg_N).toBeCloseTo(rp.fLeg0_N, 12);
        expect(forces.fArm_N).toBeCloseTo(rp.fArm0_N, 12);

        // Unilateral legs (feet cannot pull up on pedals) vs bilateral arms (hands push or pull)
        evaluateRiderForcesInto(rp, 0, 0, 0, 0, 0.25, 0, 0, 0, forces);
        expect(forces.fLeg_N).toBe(0);
        expect(forces.fArm_N).toBeLessThan(0);

        // Unloaded airborne pose yields exact zero limb force and zero elastic energy (-1g free-fall)
        const unloaded = computeUnloadedRiderPose(rp, 1.5, 0.03);
        evaluateRiderForcesInto(
          rp,
          1.5,
          0.03,
          0,
          0,
          unloaded.zD_m,
          unloaded.phiD_rad,
          0,
          0,
          forces,
        );
        expect(forces.fLeg_N).toBeCloseTo(0, 11);
        expect(forces.fArm_N).toBeCloseTo(0, 11);
        expect(
          evaluateRiderPotentialEnergy(rp, 1.5, 0.03, unloaded.zD_m, unloaded.phiD_rad),
        ).toBeCloseTo(0, 12);
      }
    }

    // Rejects degenerate unphysical totalSprungMass_kg where m_b < 1.0 kg
    const mFs = computeSprungMass_kg('front', 45, '29er');
    const mRs = computeSprungMass_kg('rear', 45, '29er');
    expect(mFs + mRs).toBeCloseTo(54.8, 9);
    expect(() => computeRiderBodyParams(46.0, 0.05, 45, 3.5)).toThrow(/totalSprungMass_kg/);
  });

  it('defaults riderEnabled to true, preserves riderEnabled: false, and hot-patches riderBodyParams', () => {
    const setup75 = createBikeSetup('floatX2', 75, '29er');
    const solverDefault = new FullBikeSolver(setup75, { terrainMode: 'flatZero' });
    expect(solverDefault.riderEnabled).toBe(true);
    expect(solverDefault.frameInertia_kgm2).toBe(FRAME_PITCH_INERTIA_KGM2);
    expect(solverDefault.riderBodyParams?.mD_kg).toBeCloseTo(74.0255, 6);
    expect(solverDefault.frameMass_kg).toBeCloseTo(10.7745, 6);

    // Free-fall drop initialization starts both frame and rider at -1.0 g
    solverDefault.initializeForDrop(1.2, 0);
    const chassisCursor = createEmptyChassisCursor();
    solverDefault.writeChassisSample(chassisCursor);
    expect(chassisCursor.frameAccG).toBeCloseTo(-1.0, 9);
    expect(chassisCursor.riderAccG).toBeCloseTo(-1.0, 9);

    for (let i = 0; i < 50; i++) {
      solverDefault.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
    }
    const stateBeforePatch = Float64Array.from(solverDefault.getState());
    const setup105 = createBikeSetup('superDeluxeCoil', 105, 'mullet', 'gripX2', true);
    solverDefault.patchSetup(setup105);
    expect(Array.from(solverDefault.getState())).toEqual(Array.from(stateBeforePatch));
    expect(solverDefault.riderBodyParams?.mD_kg).toBeCloseTo(0.943 * (105 + 3.5), 9);
    expect(solverDefault.wheelSetup).toBe('mullet');

    // Locked mode still works identically
    const lockedRes = runFullBikeTrailSimulation(
      setup75,
      { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 },
      { riderEnabled: false },
    );
    for (let i = 0; i < lockedRes.chassis.sampleCount; i++) {
      expect(lockedRes.chassis.riderHeave_m[i]).toBe(0);
      expect(lockedRes.chassis.riderPitch_rad[i]).toBe(0);
      expect(lockedRes.chassis.riderAccG[i]).toBe(lockedRes.chassis.frameAccG[i]);
    }
  });
});

describe('Gate 4 #2 — Matches half.mjs Reference Model within 1.0 Point of Peak Travel', () => {
  const half = loadHalfReferenceModel();
  const GATE4_SCENARIOS: readonly TrailScenarioId[] = [
    'brakingBumps',
    'squareEdgeHits',
    'bigDrop',
    'bermsGOuts',
    'mixedEnduro',
    'rockGarden',
    'slopedDrop',
    'jumpLine',
  ];

  for (const rearPlatformId of ['floatX2', 'superDeluxeCoil'] as const) {
    for (const scenarioId of GATE4_SCENARIOS) {
      it(`29er fox38 + ${rearPlatformId} on ${scenarioId}: peak fork & shock travel within 1.0 percentage point of half.mjs`, () => {
        const setup = createBikeSetup(rearPlatformId, 75, '29er', 'gripX2', false);
        const duration_s = TRAIL_SCENARIOS[scenarioId].duration_s;

        // half.mjs brakes with the fixed per-end G-load, not contact-patch forces (#91)
        const full = runFullBikeTrailSimulation(
          setup,
          { scenarioId, riderSpeed_mps: 7.5 },
          { singleEndBrakingLoad: true },
        );
        const ref = half.run({
          front: setup.front,
          rear: setup.rear,
          scenario: scenarioId,
          v: 7.5,
          dur: duration_s,
          rider: half.riderNom(),
        });

        const refFrontPeakPct = half.max(ref.sF);
        const refRearPeakPct = half.max(ref.sR);
        const frontDiffPts = Math.abs(full.ends.front.kpis.peakTravelPct - refFrontPeakPct);
        const rearDiffPts = Math.abs(full.ends.rear.kpis.peakTravelPct - refRearPeakPct);

        expect(frontDiffPts).toBeLessThan(1.0);
        expect(rearDiffPts).toBeLessThan(1.0);
      });
    }
  }

  it('exhibits expected physical rider isolation: lower impact travel & lower rider RMS g than rigid-rider mode', () => {
    const setup = createBikeSetup('floatX2', 75, '29er');
    const impactSprung = runFullBikeTrailSimulation(
      setup,
      { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 },
      { riderEnabled: true },
    );
    const impactRigid = runFullBikeTrailSimulation(
      setup,
      { scenarioId: 'squareEdgeHits', riderSpeed_mps: 7.5 },
      { riderEnabled: false, dynamicIndex: 0.35 },
    );

    // Sprung rider unloads sharp square-edge hits vs bolted-on rider mass
    expect(impactSprung.ends.front.kpis.peakTravelPct).toBeLessThan(
      impactRigid.ends.front.kpis.peakTravelPct - 10,
    );
    expect(impactSprung.ends.rear.kpis.peakTravelPct).toBeLessThan(
      impactRigid.ends.rear.kpis.peakTravelPct - 10,
    );

    // Legs and arms isolate the rider CG relative to the frame CG
    let frameSqSum = 0;
    let riderSqSum = 0;
    let maxRelHeave_m = 0;
    for (let i = 0; i < impactSprung.chassis.sampleCount; i++) {
      const fG = impactSprung.chassis.frameAccG[i]!;
      const rG = impactSprung.chassis.riderAccG[i]!;
      frameSqSum += fG * fG;
      riderSqSum += rG * rG;
      maxRelHeave_m = Math.max(
        maxRelHeave_m,
        Math.abs(impactSprung.chassis.riderHeave_m[i]! - impactSprung.chassis.frameHeave_m[i]!),
      );
    }
    expect(maxRelHeave_m).toBeGreaterThan(0.01);
    expect(riderSqSum).toBeLessThan(frameSqSum);
  });
});

describe('Gate 4 #3 — Static Sag Settling on Flat Ground with Rider Enabled (< 0.1% of Travel)', () => {
  for (const rearPlatformId of ['floatX2', 'superDeluxeCoil'] as const) {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
      for (const riderMass_kg of [45, 75, 120] as const) {
        it(`${wheelSetup} ${rearPlatformId} (${riderMass_kg} kg): holds static sag and settles from 0.6 m drop within 0.1% of solveStaticSag`, () => {
          const setup = createBikeSetup(
            rearPlatformId,
            riderMass_kg,
            wheelSetup,
            'gripX2',
            true,
          );
          const frontSag = solveStaticSag(setup.front);
          const rearSag = solveStaticSag(setup.rear);

          const solver = new FullBikeSolver(setup, {
            terrainMode: 'flatZero',
            riderEnabled: true,
          });

          // 1. Exact static equilibrium hold (zero drift over 2.0 s)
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
          expect(Math.abs(chassisSample.frameHeave_m)).toBeLessThan(1e-5);
          expect(Math.abs(chassisSample.framePitch_rad)).toBeLessThan(1e-5);
          expect(Math.abs(chassisSample.riderHeave_m)).toBeLessThan(1e-5);
          expect(Math.abs(chassisSample.riderPitch_rad)).toBeLessThan(1e-5);
          expect(Math.abs(chassisSample.frameAccG)).toBeLessThan(1e-4);
          expect(Math.abs(chassisSample.riderAccG)).toBeLessThan(1e-4);

          // 2. Settles back to solveStaticSag after an airborne 0.6 m drop + limb compression
          solver.initializeForDrop(0.6, 0);
          const settleSteps = 8000; // 8.0 s on flat ground
          for (let step = 0; step < settleSteps; step++) {
            solver.stepRK4(step * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
          }

          solver.writeEndTelemetrySample('front', frontSample);
          solver.writeEndTelemetrySample('rear', rearSample);
          solver.writeChassisSample(chassisSample);

          expect(Math.abs(frontSample.strokePct - frontSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(rearSample.strokePct - rearSag.staticSagPct)).toBeLessThan(0.1);
          expect(Math.abs(chassisSample.frameHeave_m)).toBeLessThan(1e-3);
          expect(Math.abs(chassisSample.framePitch_rad)).toBeLessThan(1e-3);
          expect(Math.abs(chassisSample.riderHeave_m)).toBeLessThan(1e-3);
          expect(Math.abs(chassisSample.riderPitch_rad)).toBeLessThan(1e-3);
        });
      }
    }
  }
});

describe('Gate 4 #5 — Convergence vs Uniform 16 kHz Reference (< 1.0% on Peak Stroke & RMS g)', () => {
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

  for (const scenarioId of ALL_SCENARIOS) {
    it(`29er fox38 + floatX2 on ${scenarioId}: peak stroke & RMS g within 1% of uniform 16 kHz`, () => {
      const setup = createBikeSetup('floatX2', 75, '29er');
      const trail = { scenarioId, riderSpeed_mps: 7.5 } as const;

      const adaptive = runFullBikeTrailSimulation(setup, trail, {
        baseDt_s: 0.001,
        disableAdaptiveSubstepping: false,
        riderEnabled: true,
      });
      const ref16k = runFullBikeTrailSimulation(setup, trail, {
        baseDt_s: 1 / 16000,
        disableAdaptiveSubstepping: true,
        riderEnabled: true,
      });

      const frontStrokeRelErr =
        Math.abs(adaptive.ends.front.kpis.peakTravel_mm - ref16k.ends.front.kpis.peakTravel_mm) /
        ref16k.ends.front.kpis.peakTravel_mm;
      const rearStrokeRelErr =
        Math.abs(adaptive.ends.rear.kpis.peakTravel_mm - ref16k.ends.rear.kpis.peakTravel_mm) /
        ref16k.ends.rear.kpis.peakTravel_mm;

      const frontRmsGRelErr =
        Math.abs(
          adaptive.ends.front.kpis.rmsChassisAccG - ref16k.ends.front.kpis.rmsChassisAccG,
        ) / ref16k.ends.front.kpis.rmsChassisAccG;
      const rearRmsGRelErr =
        Math.abs(
          adaptive.ends.rear.kpis.rmsChassisAccG - ref16k.ends.rear.kpis.rmsChassisAccG,
        ) / ref16k.ends.rear.kpis.rmsChassisAccG;
      const riderRmsGRelErr =
        Math.abs(adaptive.riderKpis.rmsRiderAccG - ref16k.riderKpis.rmsRiderAccG) /
        ref16k.riderKpis.rmsRiderAccG;

      expect(frontStrokeRelErr).toBeLessThan(0.01);
      expect(rearStrokeRelErr).toBeLessThan(0.01);
      expect(frontRmsGRelErr).toBeLessThan(0.01);
      expect(rearRmsGRelErr).toBeLessThan(0.01);
      expect(riderRmsGRelErr).toBeLessThan(0.01);
    });
  }

  it('mullet fox38 + superDeluxeCoil on squareEdgeHits & bigDrop: peak stroke & RMS g within 1% of uniform 16 kHz', () => {
    const setup = createBikeSetup('superDeluxeCoil', 75, 'mullet');
    for (const scenarioId of ['squareEdgeHits', 'bigDrop'] as const) {
      const trail = { scenarioId, riderSpeed_mps: 7.5 } as const;
      const adaptive = runFullBikeTrailSimulation(setup, trail, {
        baseDt_s: 0.001,
        disableAdaptiveSubstepping: false,
        riderEnabled: true,
      });
      const ref16k = runFullBikeTrailSimulation(setup, trail, {
        baseDt_s: 1 / 16000,
        disableAdaptiveSubstepping: true,
        riderEnabled: true,
      });

      expect(
        Math.abs(adaptive.ends.front.kpis.peakTravel_mm - ref16k.ends.front.kpis.peakTravel_mm) /
          ref16k.ends.front.kpis.peakTravel_mm,
      ).toBeLessThan(0.01);
      expect(
        Math.abs(adaptive.ends.rear.kpis.peakTravel_mm - ref16k.ends.rear.kpis.peakTravel_mm) /
          ref16k.ends.rear.kpis.peakTravel_mm,
      ).toBeLessThan(0.01);
      expect(
        Math.abs(
          adaptive.ends.front.kpis.rmsChassisAccG - ref16k.ends.front.kpis.rmsChassisAccG,
        ) / ref16k.ends.front.kpis.rmsChassisAccG,
      ).toBeLessThan(0.01);
      expect(
        Math.abs(adaptive.ends.rear.kpis.rmsChassisAccG - ref16k.ends.rear.kpis.rmsChassisAccG) /
          ref16k.ends.rear.kpis.rmsChassisAccG,
      ).toBeLessThan(0.01);
      expect(
        Math.abs(adaptive.riderKpis.rmsRiderAccG - ref16k.riderKpis.rmsRiderAccG) /
          ref16k.riderKpis.rmsRiderAccG,
      ).toBeLessThan(0.01);
    }
  });
});

describe('Gate 4 #9 Edge Weights & Setups — 45 kg / 120 kg Riders, Mullet & 2.0 m Drop Stability', () => {
  for (const wheelSetup of ['29er', 'mullet'] as const) {
    for (const rearPlatformId of ['floatX2', 'superDeluxeCoil'] as const) {
      for (const riderMass_kg of [45, 120] as const) {
        it(`${wheelSetup} fox38 + ${rearPlatformId} at ${riderMass_kg} kg: finite, bounded, dissipative on mixedEnduro & 2.0 m drop`, () => {
          const setup = createBikeSetup(rearPlatformId, riderMass_kg, wheelSetup, 'gripX2', true);

          // 1. Full 12 s mixedEnduro trail run
          const res = runFullBikeTrailSimulation(setup, {
            scenarioId: 'mixedEnduro',
            riderSpeed_mps: 7.5,
          });
          expect(Number.isFinite(res.riderKpis.peakRiderAccG)).toBe(true);
          expect(Number.isFinite(res.riderKpis.rmsRiderAccG)).toBe(true);
          expect(res.riderKpis.peakRiderAccG).toBeGreaterThan(0.2);
          expect(res.riderKpis.peakRiderAccG).toBeLessThan(35);
          expect(res.ends.front.kpis.peakTravelPct).toBeGreaterThan(15);
          expect(res.ends.front.kpis.peakTravelPct).toBeLessThan(102);
          expect(res.ends.rear.kpis.peakTravelPct).toBeGreaterThan(20);
          expect(res.ends.rear.kpis.peakTravelPct).toBeLessThan(102);

          for (let i = 0; i < res.chassis.sampleCount; i++) {
            expect(Number.isFinite(res.chassis.frameHeave_m[i]!)).toBe(true);
            expect(Number.isFinite(res.chassis.framePitch_rad[i]!)).toBe(true);
            expect(Number.isFinite(res.chassis.riderHeave_m[i]!)).toBe(true);
            expect(Number.isFinite(res.chassis.riderPitch_rad[i]!)).toBe(true);
            expect(Number.isFinite(res.chassis.frameAccG[i]!)).toBe(true);
            expect(Number.isFinite(res.chassis.riderAccG[i]!)).toBe(true);
          }

          // 2. 2.0 m flat drop: bounded stroke and strictly dissipative post-impact energy
          const dropHeight_m = 2.0;
          const tImpact_s = Math.sqrt((2 * dropHeight_m) / GRAVITY_MPS2);
          const solver = new FullBikeSolver(setup, { terrainMode: 'flatZero' });
          solver.initializeForDrop(dropHeight_m, 0);

          const frontMaxAllowed_m =
            SUSPENSION_MODELS[setup.front.platformId].maxStroke_m + 0.002;
          const rearMaxAllowed_m =
            SUSPENSION_MODELS[setup.rear.platformId].maxStroke_m + 0.002;

          let minEnergy_J = Infinity;
          let maxEnergyRise_J = 0;
          const frontCursor = createEmptyTelemetryCursor();
          const rearCursor = createEmptyTelemetryCursor();

          for (let step = 0; step < 1800; step++) {
            const t_s = step * BASE_PHYSICS_DT_S;
            solver.stepRK4(t_s, BASE_PHYSICS_DT_S);
            solver.writeEndTelemetrySample('front', frontCursor);
            solver.writeEndTelemetrySample('rear', rearCursor);

            expect(frontCursor.stroke_m).toBeGreaterThanOrEqual(-0.005);
            expect(frontCursor.stroke_m).toBeLessThanOrEqual(frontMaxAllowed_m);
            expect(rearCursor.stroke_m).toBeGreaterThanOrEqual(-0.005);
            expect(rearCursor.stroke_m).toBeLessThanOrEqual(rearMaxAllowed_m);

            if (solver.getTime_s() >= tImpact_s - 0.002) {
              const energy_J = solver.computeMechanicalEnergy_J(0, 0);
              expect(Number.isFinite(energy_J)).toBe(true);
              maxEnergyRise_J = Math.max(maxEnergyRise_J, energy_J - minEnergy_J);
              minEnergy_J = Math.min(minEnergy_J, energy_J);
            }
          }
          expect(maxEnergyRise_J).toBeLessThan(0.01);
        });
      }
    }
  }
});
