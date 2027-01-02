/**
 * Stage 4 (#168): bumps push the wheel back as well as up (F-06), and the fork leans with the frame,
 * so pitch and dive change the head angle and the wheelbase (F-08).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAME_GEOMETRIES } from '../../src/physics/constants/frameGeometry';
import { getDefaultTuningForPlatform } from '../../src/physics/constants/oemSpecs';
import {
  FORK_LEAN_EASE_RAD,
  FORK_LEAN_EXACT_NOSE_DOWN_RAD,
  FORK_LEAN_EXACT_NOSE_UP_RAD,
  computeForkLean_rad,
  createForkKinematicsAdapter,
  createPitchedForkScratch,
} from '../../src/physics/kinematics';
import {
  FullBikeSolver,
  type FullBikeSolverOptions,
  runFullBikeTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';
import * as scenarios from '../../src/physics/tracks/scenarios';
import type {
  BikeSetupTuning,
  TelemetrySampleCursor,
  TrailScenarioId,
} from '../../src/types/contracts';

const DT_S = 0.001;
const HTA_RAD = FRAME_GEOMETRIES['29er'].hta_rad;
const SETBACK_M = 0.015;

const stock = (): BikeSetupTuning => ({
  front: getDefaultTuningForPlatform('fox38'),
  rear: getDefaultTuningForPlatform('floatX2'),
});

const sample = (solver: FullBikeSolver, end: 'front' | 'rear') => {
  const out = {} as TelemetrySampleCursor;
  solver.writeEndTelemetrySample(end, out);
  return out;
};

afterEach(() => vi.restoreAllMocks());

describe('F-08 — the fork leans with the frame', () => {
  const fork = createForkKinematicsAdapter('29er');
  const solve = (deltaZw_m: number, pitch_rad: number, vel_mps = 0, rate_radps = 0) => {
    const out = createPitchedForkScratch();
    fork.solvePitchedInto(deltaZw_m, vel_mps, pitch_rad, rate_radps, SETBACK_M, out);
    return out;
  };

  it('equals the fixed fork when the frame is level', () => {
    const level = solve(0.08, 0, 1.3);
    expect(level.stroke_m).toBeCloseTo(0.08 / Math.sin(HTA_RAD), 12);
    expect(level.shaftVel_mps).toBeCloseTo(1.3 / Math.sin(HTA_RAD), 12);
  });

  it('puts the axle where a fork turned with the frame puts it', () => {
    const lever_m = 0.7;
    const sag_m = SETBACK_M / Math.cos(HTA_RAD);
    for (const p of [-0.5, -0.2, 0.1, 0.35]) {
      for (const stroke_m of [0, 0.05, 0.15]) {
        // Rise of the axle along a fork at HTA - p, plus the rise the small-angle sag lever leaves out
        const rise_m = stroke_m * Math.sin(HTA_RAD - p) + SETBACK_M * p;
        const out = solve(rise_m, p);
        expect(out.stroke_m).toBeCloseTo(stroke_m, 12);
        // Lever to the axle: it has moved back from where it stood at sag
        const back_m = stroke_m * Math.cos(HTA_RAD - p) - sag_m * Math.cos(HTA_RAD);
        expect(lever_m + out.leverShift_m).toBeCloseTo(lever_m - back_m, 12);
      }
    }
  });

  it('gives speeds and levers that are exact derivatives of the stroke at any pitch, so they add no energy', () => {
    const h = 1e-6;
    for (let p = -3; p <= 3; p += 0.137) {
      for (const dz of [-0.01, 0.03, 0.12]) {
        const at = solve(dz, p, 0.9, 1.7);
        const dDz = (solve(dz + h, p).stroke_m - solve(dz - h, p).stroke_m) / (2 * h);
        const dPitch = (solve(dz, p + h).stroke_m - solve(dz, p - h).stroke_m) / (2 * h);
        expect(1 / at.motionRatio).toBeCloseTo(dDz, 6);
        expect(-at.leverShift_m / at.motionRatio).toBeCloseTo(dPitch, 6);
        expect(at.shaftVel_mps).toBeCloseTo(0.9 * dDz + 1.7 * dPitch, 6);
      }
    }
  });

  it('follows the pitch exactly while riding and never lets the fork lie flat', () => {
    for (const deg of [-45, -36, 0, 22, 25]) {
      const p = (deg * Math.PI) / 180;
      expect(computeForkLean_rad(p)).toBeCloseTo(p, 12);
    }
    for (let p = -2 * Math.PI; p <= 2 * Math.PI; p += 0.01) {
      const lean = computeForkLean_rad(p);
      expect(lean).toBeLessThanOrEqual(FORK_LEAN_EXACT_NOSE_UP_RAD + FORK_LEAN_EASE_RAD);
      expect(lean).toBeGreaterThanOrEqual(-FORK_LEAN_EXACT_NOSE_DOWN_RAD - FORK_LEAN_EASE_RAD);
      expect(Math.sin(HTA_RAD - lean)).toBeGreaterThan(0.48);
    }
  });

  it('stays finite when a fast jump pitches the bike past 64 degrees, where the fork would lie flat', () => {
    const { chassis } = runFullBikeTrailSimulation(stock(), {
      scenarioId: 'jumpLine',
      riderSpeed_mps: 15,
    });
    expect(Math.max(...chassis.framePitch_rad)).toBeGreaterThan(HTA_RAD);
    expect(chassis.frameHeave_m.every(Number.isFinite)).toBe(true);
  });

  it('starts a drop with both wheels at the drop height and the fork at its free length', () => {
    const solver = new FullBikeSolver(stock());
    solver.initializeForDrop(1, 0);
    const before = sample(solver, 'front');
    expect(solver.getState()[2]!).toBeCloseTo(1, 9);
    expect(solver.getState()[3]!).toBeCloseTo(1, 9);
    // At free length the springs push the wheel out with no more than its own friction
    for (let i = 0; i < 50; i++) solver.stepRK4(i * DT_S, DT_S);
    expect(Math.abs(sample(solver, 'front').stroke_m - before.stroke_m)).toBeLessThan(0.001);
  });
});

describe('F-06 — a slope pushes the wheel back as well as up', () => {
  const SPEED_MPS = 7.5;
  /** Ride up a steady ramp until the ends settle. */
  const climb = (slope: number, options: FullBikeSolverOptions = {}) => {
    vi.spyOn(scenarios, 'sampleTerrainInto').mockImplementation((_id, t, v, _end, _w, out) => {
      out.elevation_m = slope * v * t;
      out.velocity_mps = slope * v;
      out.externalG = 0;
    });
    vi.spyOn(scenarios, 'evaluateBrakingDecel_g').mockReturnValue(0);
    const solver = new FullBikeSolver(stock(), {
      terrainMode: 'trail',
      trailConfig: { scenarioId: 'squareEdgeHits', riderSpeed_mps: SPEED_MPS },
      dynamicHeadAngleEnabled: false,
      wheelSpinEnabled: false,
      ...options,
    });
    for (let i = 0; i < 12_000; i++) solver.stepRK4(i * DT_S, DT_S);
    return { front: sample(solver, 'front'), rear: sample(solver, 'rear') };
  };

  it('loads the fork with the push along its axis, and leaves the vertical load alone', () => {
    const flat = climb(0);
    const ramp = climb(0.2);
    expect(Math.abs(ramp.front.tyreForce_N - flat.front.tyreForce_N)).toBeLessThan(1);
    const gain_N = ramp.front.springForce_N - flat.front.springForce_N;
    expect(Math.abs(gain_N - 0.2 * flat.front.tyreForce_N * Math.cos(HTA_RAD))).toBeLessThan(2);
  });

  it('is zero on flat ground, and off when asked', () => {
    expect(climb(0).front.stroke_m).toBe(climb(0, { stepImpactEnabled: false }).front.stroke_m);
    const off = climb(0.2, { stepImpactEnabled: false });
    expect(off.front.springForce_N).toBeCloseTo(climb(0).front.springForce_N, 0);
  });

  it('uses at least 10 points more fork on Square-Edge Hits and never bottoms out', () => {
    const run = (scenarioId: TrailScenarioId, stepImpactEnabled: boolean) =>
      runFullBikeTrailSimulation(
        stock(),
        { scenarioId, riderSpeed_mps: SPEED_MPS },
        { stepImpactEnabled },
      ).ends.front.kpis;
    const on = run('squareEdgeHits', true);
    expect(on.peakTravelPct).toBeGreaterThan(run('squareEdgeHits', false).peakTravelPct + 10);
    expect(on.bottomOutCount).toBe(0);
  });
});

describe('Static sag is unchanged', () => {
  it('holds the solved sag with both changes on', () => {
    const solver = new FullBikeSolver(stock(), { terrainMode: 'flatZero' });
    for (let i = 0; i < 1000; i++) solver.stepRK4(i * DT_S, DT_S);
    expect(sample(solver, 'front').stroke_m).toBeCloseTo(solveStaticSag(stock().front).staticSag_m, 6);
    expect(sample(solver, 'rear').stroke_m).toBeCloseTo(solveStaticSag(stock().rear).staticSag_m, 6);
  });
});
