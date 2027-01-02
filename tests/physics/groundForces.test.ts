/**
 * #91: braking and pedalling forces enter at the contact patches and reach each end of the
 * suspension through the frame geometry, not as a fixed load change.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAME_GEOMETRIES } from '../../src/physics/constants/frameGeometry';
import {
  BRAKE_FRONT_SHARE,
  BRAKING_DECEL_G,
  GRAVITY_MPS2,
  WHEEL_SETUP_CHASSIS_PROFILES,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  computeBrakePatchSlope,
  computeDrivePatchSlope,
  createForkKinematicsAdapter,
  getHorstLinkLut,
  patchSlopeToAntiPct,
  solveHorstLinkFromStrokeExact,
  solveHorstLinkFromWheelTravelExact,
} from '../../src/physics/kinematics';
import {
  FullBikeSolver,
  type FullBikeSolverOptions,
  runFullBikeTrailSimulation,
} from '../../src/physics/solvers';
import * as scenarios from '../../src/physics/tracks/scenarios';
import type {
  BikeSetupTuning,
  ChassisSampleCursor,
  TelemetrySampleCursor,
  TrailScenarioId,
  WheelSetupId,
} from '../../src/types/contracts';
import { brakedFrontGain } from '../helpers/brakedFront';

const WHEELS: readonly WheelSetupId[] = ['29er', 'mullet', '27.5'];
const DT_S = 0.001;
const HTA_RAD = FRAME_GEOMETRIES['29er'].hta_rad;
const BRAKED = { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 } as const;

const stock = (wheelSetup: WheelSetupId = '29er'): BikeSetupTuning => ({
  front: { ...getDefaultTuningForPlatform('fox38'), wheelSetup },
  rear: { ...getDefaultTuningForPlatform('floatX2'), wheelSetup },
});

const antiPct = (wheelSetup: WheelSetupId, strokeFraction: number) => {
  const geom = FRAME_GEOMETRIES[wheelSetup];
  const state = solveHorstLinkFromStrokeExact(65 * strokeFraction, geom);
  return {
    rise: patchSlopeToAntiPct(computeBrakePatchSlope(state, geom), geom),
    squat: patchSlopeToAntiPct(computeDrivePatchSlope(state, geom), geom),
  };
};

const sample = (solver: FullBikeSolver, end: 'front' | 'rear') => {
  const out = {} as TelemetrySampleCursor;
  solver.writeEndTelemetrySample(end, out);
  return out;
};

const ride = (solver: FullBikeSolver, from_s: number, to_s: number, each?: () => void) => {
  for (let i = Math.round(from_s / DT_S); i < Math.round(to_s / DT_S); i++) {
    solver.stepRK4(i * DT_S, DT_S);
    each?.();
  }
};

/** Flat ground at a height, braked steadily at `decel_g`. */
function mockGround(elevation_m: number, decel_g: number): void {
  vi.spyOn(scenarios, 'sampleTerrainInto').mockImplementation((_id, _t, _v, _end, _w, out) => {
    out.elevation_m = elevation_m;
    out.velocity_mps = 0;
    out.externalG = 0;
  });
  vi.spyOn(scenarios, 'evaluateBrakingDecel_g').mockReturnValue(decel_g);
}

/** Loads and shaft forces once steady braking on flat ground has settled. */
function settleUnderBraking(decel_g: number, options: FullBikeSolverOptions = {}) {
  mockGround(0, decel_g);
  const solver = new FullBikeSolver(stock(), { trailConfig: BRAKED, ...options });
  ride(solver, 0, 15);
  const chassis = {} as ChassisSampleCursor;
  solver.writeChassisSample(chassis);
  return {
    front: sample(solver, 'front'),
    rear: sample(solver, 'rear'),
    pitch_rad: chassis.framePitch_rad,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('Anti-rise and anti-squat come from the linkage (#91)', () => {
  it('matches the physics review on the 29er: 33% and 105% at sag, 15% anti-squat at full travel', () => {
    expect(antiPct('29er', 0.3).rise).toBeCloseTo(32.8, 0);
    expect(antiPct('29er', 0.3).squat).toBeCloseTo(105.2, 0);
    expect(antiPct('29er', 1).squat).toBeCloseTo(14.6, 0);
  });

  it.each(WHEELS)('%s: exact slopes equal finite differences of the pivots, and the tables equal both', (wheelSetup) => {
    const geom = FRAME_GEOMETRIES[wheelSetup];
    const lut = getHorstLinkLut(wheelSetup);
    const seatstayAngle = (zw_mm: number) => {
      const { horst, rockerSeatstay } = solveHorstLinkFromWheelTravelExact(zw_mm, geom).pivots_mm;
      return Math.atan2(rockerSeatstay.y - horst.y, rockerSeatstay.x - horst.x);
    };
    const axleX = (zw_mm: number) => solveHorstLinkFromWheelTravelExact(zw_mm, geom).pivots_mm.axle.x;
    const h = 1e-3;
    for (let zw_mm = 0.1; zw_mm < 160; zw_mm += 7.3) {
      const state = solveHorstLinkFromWheelTravelExact(zw_mm, geom);
      const patchSlope =
        (axleX(zw_mm + h) - axleX(zw_mm - h)) / (2 * h) +
        (geom.rearWheelRadius_mm * (seatstayAngle(zw_mm + h) - seatstayAngle(zw_mm - h))) / (2 * h);
      expect(computeBrakePatchSlope(state, geom)).toBeCloseTo(patchSlope, 6);
      expect(lut.evaluateBrakePatchSlope(zw_mm)).toBeCloseTo(patchSlope, 5);
      expect(lut.evaluateAxleSlope(zw_mm)).toBeCloseTo((axleX(zw_mm + h) - axleX(zw_mm - h)) / (2 * h), 5);
      expect(lut.evaluateDrivePatchSlope(zw_mm)).toBeCloseTo(computeDrivePatchSlope(state, geom), 5);
    }
  });
});

describe('Braking reaches both ends of the bike (#91)', () => {
  const total_N =
    (75 + 3.5 + WHEEL_SETUP_CHASSIS_PROFILES['29er'].bikeMass_kg) * GRAVITY_MPS2;

  it('moves load to the front wheel, dives the fork along its axis and lets the rear rise by its geometry', () => {
    const rest = settleUnderBraking(0);
    const braked = settleUnderBraking(BRAKING_DECEL_G);
    const brake_N = BRAKING_DECEL_G * total_N;
    const {
      gain_N: transfer_N,
      headAngle_rad,
      shortening_m,
    } = brakedFrontGain(rest.front, braked.front, braked.pitch_rad, brake_N);
    expect(shortening_m).toBeGreaterThan(0.01);

    // The ground carries exactly the weight transfer: nothing is counted twice
    expect(Math.abs(braked.front.tyreForce_N - rest.front.tyreForce_N - transfer_N)).toBeLessThan(1);
    expect(Math.abs(rest.rear.tyreForce_N - braked.rear.tyreForce_N - transfer_N)).toBeLessThan(1);

    // The fork holds its share of that plus the brake force's push along the steering axis
    const frontBrake_N = BRAKE_FRONT_SHARE * brake_N;
    const forkGain_N = braked.front.springForce_N - rest.front.springForce_N;
    const expectedForkGain_N =
      (rest.front.springForce_N / Math.sin(HTA_RAD) + transfer_N) * Math.sin(headAngle_rad) +
      frontBrake_N * Math.cos(headAngle_rad) -
      rest.front.springForce_N;
    expect(Math.abs(forkGain_N - expectedForkGain_N)).toBeLessThan(2);
    expect(braked.front.stroke_m).toBeGreaterThan(rest.front.stroke_m + 0.02);

    // The linkage holds part of the rear load change, so the shock extends less than it would alone
    const lut = getHorstLinkLut('29er');
    const zw_mm = braked.rear.wheelTravel_m * 1e3;
    const wheelForce_N = (s: TelemetrySampleCursor) =>
      s.springForce_N / lut.evaluateFromWheelTravelMm(s.wheelTravel_m * 1e3).leverageRatio;
    const held_N = -(brake_N - frontBrake_N) * lut.evaluateBrakePatchSlope(zw_mm);
    expect(held_N).toBeGreaterThan(0.2 * (brake_N - frontBrake_N));
    const rearDrop_N = wheelForce_N(rest.rear) - wheelForce_N(braked.rear);
    expect(Math.abs(rearDrop_N - (transfer_N - held_N))).toBeLessThan(2);
    expect(braked.rear.stroke_m).toBeLessThan(rest.rear.stroke_m - 0.002);
  });

  it('350 N at the front patch pushes about 150 N along the fork', () => {
    const { cosHta } = createForkKinematicsAdapter('29er');
    expect(350 * cosHta).toBeCloseTo(154, 0);
  });

  it('lets go of a wheel that is off the ground', () => {
    const fall = (decel_g: number) => {
      mockGround(-5, decel_g);
      const solver = new FullBikeSolver(stock(), { trailConfig: BRAKED });
      ride(solver, 0, 0.3);
      return Array.from(solver.getState());
    };
    expect(fall(1)).toEqual(fall(0));
  });

  it('dives the fork further than the old fixed load on Braking Bumps, and changes no other course', () => {
    const run = (scenarioId: TrailScenarioId, singleEndBrakingLoad: boolean) =>
      runFullBikeTrailSimulation(stock(), { scenarioId, riderSpeed_mps: 7.5 }, { singleEndBrakingLoad })
        .ends;
    const forces = run('brakingBumps', false);
    const fixed = run('brakingBumps', true);
    expect(forces.front.kpis.packingDriftPct).toBeGreaterThan(fixed.front.kpis.packingDriftPct + 2);

    for (const scenarioId of ['squareEdgeHits', 'mixedEnduro'] as const) {
      const a = run(scenarioId, false);
      const b = run(scenarioId, true);
      expect(a.front.slab.stroke_m).toEqual(b.front.slab.stroke_m);
      expect(a.rear.slab.stroke_m).toEqual(b.rear.slab.stroke_m);
    }
  });
});

describe('Pedalling reaches the suspension when the solver is given a crank torque (#91)', () => {
  const pedal = (meanCrankTorque_Nm: number) => {
    const solver = new FullBikeSolver(stock(), {
      pedalling: { meanCrankTorque_Nm, cadence_rpm: 80 },
    });
    ride(solver, 0, 12);
    const fork: number[] = [];
    const shock: number[] = [];
    // 3 s = 4 crank turns = 8 power strokes
    ride(solver, 12, 15, () => {
      fork.push(sample(solver, 'front').stroke_m * 1e3);
      shock.push(sample(solver, 'rear').stroke_m * 1e3);
    });
    return { fork, shock };
  };
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  const swing = (x: number[]) => Math.max(...x) - Math.min(...x);

  it('bobs twice per crank turn, lightens the fork, and anti-squat near 100% holds the shock up', () => {
    const rest = pedal(0);
    const hard = pedal(60);
    expect(swing(rest.fork)).toBeLessThan(0.1);
    expect(swing(hard.fork)).toBeGreaterThan(2);
    expect(swing(hard.shock)).toBeGreaterThan(0.1);
    expect(mean(hard.fork)).toBeLessThan(mean(rest.fork) - 3);
    // Without the chain the shock would sink by several millimetres under this load transfer
    expect(Math.abs(mean(hard.shock) - mean(rest.shock))).toBeLessThan(1);

    const m = mean(hard.fork);
    const upCrossings = hard.fork.filter((s, i) => i > 0 && hard.fork[i - 1]! < m && s >= m).length;
    expect(Math.abs(upCrossings - 8)).toBeLessThanOrEqual(1);
  });
});
