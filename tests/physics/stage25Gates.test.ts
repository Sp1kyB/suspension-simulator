/**
 * Stage 2.5 verify gates (physics overhaul PR-3): #158-#167, F-07 of #168 and T-12.
 * G-2.5a RK4 stability, G-2.5b full-rate KPIs, G-2.5c structural and OEM fixes.
 */
import { describe, expect, it } from 'vitest';
import {
  createCoilSpringModel,
  createSuspensionShaftPort,
  evaluateFrictionForce,
  resolveDamperCoefficients,
} from '../../src/physics/components';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDamperSpec,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import { createKinematicsAdapterForPlatform } from '../../src/physics/kinematics';
import { computeRunKpis } from '../../src/physics/kpi/computeKpis';
import {
  BASE_PHYSICS_DT_S,
  EIGENVALUE_STEP_LIMIT,
  FullBikeLiveStepper,
  FullBikeSolver,
  LiveSimulationStepper,
  MAX_SUBSTEPS,
  QuarterBikeSolver,
  boundWheelDamping_Ns_m,
  createEndMotion,
  type EndMotion,
  runFullBikeTrailSimulation,
  runTrailSimulation,
  selectZoneTicks,
  solveStaticSag,
  solveUnloadedTopOutStroke,
} from '../../src/physics/solvers';
import {
  evaluateExternalG,
  getScenarioHitWindows,
  sampleTerrain,
} from '../../src/physics/tracks/scenarios';
import { isSameBikeSetup } from '../../src/store/bikeSetup';
import type {
  BikeSetupTuning,
  HboPosition,
  RunKpiSummary,
  SuspensionTuningParams,
  TrailScenarioId,
} from '../../src/types/contracts';

/** RK4 stability limit on the negative real axis. */
const RK4_REAL_LIMIT = 2.785;
const COURSES = Object.keys(TRAIL_SCENARIOS) as TrailScenarioId[];

const coil = (hboPosition: HboPosition = 3): SuspensionTuningParams => ({
  ...getDefaultTuningForPlatform('superDeluxeCoil', 75),
  hboPosition,
});
const bike = (rear: SuspensionTuningParams): BikeSetupTuning => ({
  front: getDefaultTuningForPlatform('fox38', 75),
  rear,
});

interface GuardLog {
  /** Largest |h * lambda| of steps that were still free to refine further */
  free: number;
  /** ... and of steps already at the 16 kHz cap */
  capped: number;
}

/**
 * Logs |h * lambda| of every substep. The damping slope is measured by finite difference on the real
 * shaft force, so it does not rely on the bound that the guard itself uses.
 */
function logGuard(solver: QuarterBikeSolver): GuardLog {
  const s = solver as any;
  const log: GuardLog = { free: 0, capped: 0 };
  const select = s.selectSubstepTicks.bind(s) as (dt_s: number) => number;
  s.selectSubstepTicks = (dt_s: number) => {
    const ticks = select(dt_s);
    const m = s.evalMotion;
    const force = (v: number) =>
      solver.shaftPort.evaluateShaftForces(m.stroke_m, v, m.normalLoad_N).total_N;
    const dv = 1e-6;
    const slope = (force(m.shaftVel_mps + dv) - force(m.shaftVel_mps - dv)) / (2 * dv);
    const invMass = 1 / (1 / s.relativeCompliance + s.relativeInertia_kg);
    const hLambda =
      (((ticks * dt_s) / MAX_SUBSTEPS) * slope * invMass) / (m.motionRatio * m.motionRatio);
    if (ticks > 1) log.free = Math.max(log.free, hLambda);
    else log.capped = Math.max(log.capped, hLambda);
    return ticks;
  };
  return log;
}

/** The same log for the full bike, whose two shafts share the frame: the larger root of the pair. */
function logFullBikeGuard(solver: FullBikeSolver): GuardLog {
  const s = solver as any;
  const log: GuardLog = { free: 0, capped: 0 };
  const select = s.selectSubstepTicks.bind(s) as (dt_s: number) => number;
  s.selectSubstepTicks = (dt_s: number) => {
    const ticks = select(dt_s);
    const wheelDamping = (port: typeof s.frontShaftPort, m: EndMotion) => {
      const force = (v: number) => port.evaluateShaftForces(m.stroke_m, v, m.normalLoad_N).total_N;
      const dv = 1e-6;
      const slope = (force(m.shaftVel_mps + dv) - force(m.shaftVel_mps - dv)) / (2 * dv);
      return slope / (m.motionRatio * m.motionRatio);
    };
    const cF = wheelDamping(s.frontShaftPort, s.frontEval);
    const cR = wheelDamping(s.rearShaftPort, s.rearEval);
    // Mass matrix of the two wheel-to-frame motions: the inverse of the compliance without F-07, plus
    // the fork's fore-aft inertia. The guard inverts the whole matrix in closed form instead
    const invM = 1 / s.frameMass_kg;
    const invI = 1 / s.frameInertia_kgm2;
    const lF = s.frontFrameLever_m;
    const lR = s.rearFrameLever_m;
    const a = invM + lF * lF * invI + 1 / s.frontUnsprungMass_kg;
    const b = invM + lF * lR * invI;
    const d = invM + lR * lR * invI + 1 / s.rearUnsprungMass_kg;
    const det = a * d - b * b;
    const mFF = d / det + s.frontRelativeInertia_kg;
    const mFR = -b / det;
    const mRR = a / det;
    // det(C - lambda M) = 0
    const qa = mFF * mRR - mFR * mFR;
    const qb = cF * mRR + cR * mFF;
    const lambda = (qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * cF * cR))) / (2 * qa);
    const hLambda = ((ticks * dt_s) / MAX_SUBSTEPS) * lambda;
    if (ticks > 1) log.free = Math.max(log.free, hLambda);
    else log.capped = Math.max(log.capped, hLambda);
    return ticks;
  };
  return log;
}

function dropped(tuning: SuspensionTuningParams, height_m: number): QuarterBikeSolver {
  const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
  const topOut_m = solver.kinematics.solveWheelTravelFromStroke(solveUnloadedTopOutStroke(tuning));
  solver.setState(height_m - topOut_m, 0, height_m, 0, 0);
  return solver;
}

describe('G-2.5a — RK4 stays inside its stability limit (#158, #159)', () => {
  it('friction keeps the v_fric = 3 mm/s width and its Stribeck peak under bushing load', () => {
    const { endStops } = SUSPENSION_MODELS.fox38;
    const load_N = 2000;
    const kinetic_N = endStops.sealDynamic_N + endStops.bushingMu * load_N;
    // Three widths from rest the fork already holds with more than its sliding friction
    expect(evaluateFrictionForce(0.009, load_N, endStops)).toBeGreaterThan(kinetic_N);
    for (const load of [0, 700, 5000]) {
      const mag = endStops.sealBreakaway_N + endStops.bushingMu * load;
      const slope = evaluateFrictionForce(1e-7, load, endStops) / 1e-7;
      expect(slope / (mag / 0.003)).toBeCloseTo(1, 4);
    }
  });

  it('HBO follows c * u^2 * v^2, blocks compression only and stays open below 80% stroke', () => {
    const { spring, maxStroke_m } = SUSPENSION_MODELS.superDeluxeCoil;
    expect(spring.type).toBe('coil');
    const hboSpec = getDamperSpec('superDeluxeCoil', 'rc2t').damper.hbo!;
    for (const pos of [1, 2, 3, 4, 5] as const) {
      const port = createSuspensionShaftPort(coil(pos), 'dynamic');
      const hbo = (s: number, v: number) => port.evaluateShaftForces(s * maxStroke_m, v, 0).hbo_N;
      const c = hboSpec.turbulentCoeffsByPosition_Ns2_m2![pos - 1]!;
      expect(hbo(0.9, 0.4)).toBeCloseTo(c * 0.5 ** 2 * 0.4 ** 2, 6);
      expect(hbo(0.9, 0.8) / hbo(0.9, 0.4)).toBeCloseTo(4, 9);
      expect(hbo(0.9, -0.8)).toBe(0);
      expect(hbo(0.79, 3)).toBe(0);
    }
  });

  it('the slope bound is never below the measured slope anywhere in its range', () => {
    for (const tuning of [
      getDefaultTuningForPlatform('fox38', 75),
      getDefaultTuningForPlatform('floatX2', 75),
      { ...coil(5), climbSwitch: 'threshold' as const },
    ]) {
      const port = createSuspensionShaftPort(tuning, 'dynamic');
      for (const frac of [-0.01, 0.3, 0.85, 0.97, 1.01]) {
        const s = frac * port.maxStroke_m;
        for (let v = -3; v <= 3; v += 0.0313) {
          const dv = 1e-6;
          const slope =
            (port.evaluateShaftForces(s, v + dv, 900).total_N -
              port.evaluateShaftForces(s, v - dv, 900).total_N) /
            (2 * dv);
          const bound = port.boundVelocitySlope(s, s, v - dv, v + dv, 900);
          expect(bound, `${tuning.platformId} s=${frac} v=${v}`).toBeGreaterThanOrEqual(
            slope * (1 - 1e-6) - 1e-3,
          );
        }
      }
    }
  });

  for (const [label, tuning] of [
    ['fox38', getDefaultTuningForPlatform('fox38', 75)],
    ['floatX2', getDefaultTuningForPlatform('floatX2', 75)],
    ['coil HBO Pos 1', coil(1)],
    ['coil HBO Pos 5', coil(5)],
  ] as const) {
    it(`${label}: |h*lambda| <= 1.8 on every course, and inside the RK4 limit at the 16 kHz cap`, () => {
      for (const scenarioId of COURSES) {
        const solver = new QuarterBikeSolver(tuning, {
          terrainMode: 'trail',
          trailConfig: { scenarioId, riderSpeed_mps: 7.5 },
        });
        // Start on the course's own ground: the Big Drop deck is not at zero height
        const start = sampleTerrain(scenarioId, 0, 7.5, tuning.platformId === 'fox38' ? 'front' : 'rear');
        solver.initializeAtStaticEquilibrium(solveStaticSag(tuning), start.elevation_m);
        const log = logGuard(solver);
        for (let i = 0; i < 4000; i++) solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
        expect(log.free, scenarioId).toBeLessThanOrEqual(EIGENVALUE_STEP_LIMIT);
        expect(log.capped, scenarioId).toBeLessThan(RK4_REAL_LIMIT);
      }
    }, 30_000);
  }

  for (const [label, rear] of [
    ['floatX2', getDefaultTuningForPlatform('floatX2', 75)],
    ['coil HBO Pos 5', coil(5)],
  ] as const) {
    it(`full bike with ${label}: |h*lambda| <= 1.8 on every course, and inside the RK4 limit at the 16 kHz cap`, () => {
      const setup = bike(rear);
      for (const scenarioId of COURSES) {
        // Mixed Enduro lands its drop near 9.5 s, Jump Line its last jump near 6 s
        const steps = scenarioId === 'mixedEnduro' ? 11_000 : scenarioId === 'jumpLine' ? 7000 : 4000;
        const trailConfig = { scenarioId, riderSpeed_mps: 7.5 };
        const solver = new FullBikeSolver(setup, { terrainMode: 'trail', trailConfig });
        // Start on the course's own ground: the Big Drop deck is not at zero height
        const start = sampleTerrain(scenarioId, 0, 7.5, 'front');
        solver.initializeAtStaticEquilibrium(
          solveStaticSag(setup.front),
          solveStaticSag(setup.rear),
          start.elevation_m,
        );
        const log = logFullBikeGuard(solver);
        for (let i = 0; i < steps; i++) solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
        expect(log.free, scenarioId).toBeLessThanOrEqual(EIGENVALUE_STEP_LIMIT);
        expect(log.capped, scenarioId).toBeLessThan(RK4_REAL_LIMIT);
      }
    }, 30_000);
  }

  it('a 2.0 m flat landing is passive and converged, even where the cap leaves |h*lambda| above 1.8', () => {
    for (const tuning of [
      getDefaultTuningForPlatform('fox38', 75),
      getDefaultTuningForPlatform('fox38', 115),
      coil(5),
    ]) {
      const fall = (dt_s: number) => {
        const solver = dropped(tuning, 2);
        let peak_m = 0;
        let minEnergy_J = Infinity;
        let rise_J = 0;
        for (let i = 0; i < Math.round(1.2 / dt_s); i++) {
          solver.stepRK4(i * dt_s, dt_s);
          const y = solver.getState();
          const k = solver.kinematics.solveFromWheelCompression(y[2]! - y[0]!, 0, false);
          peak_m = Math.max(peak_m, k.stroke_m);
          if (solver.getTime_s() > 0.64) {
            const energy_J = solver.computeMechanicalEnergy_J(0);
            rise_J = Math.max(rise_J, energy_J - minEnergy_J);
            minEnergy_J = Math.min(minEnergy_J, energy_J);
          }
        }
        return { peak_m, rise_J };
      };
      const run = fall(BASE_PHYSICS_DT_S);
      const ref = fall(BASE_PHYSICS_DT_S / 8); // the same solver, up to 128 kHz
      expect(run.rise_J).toBeLessThan(0.01);
      expect(Math.abs(run.peak_m / ref.peak_m - 1)).toBeLessThan(0.002);
    }
  });

  it('a 2.0 m full-bike landing matches a run eight times finer, where the cap is exceeded most', () => {
    for (const kg of [75, 115]) {
      const setup = {
        front: getDefaultTuningForPlatform('fox38', kg),
        rear: getDefaultTuningForPlatform('superDeluxeCoil', kg),
      };
      const land = (dt_s: number) => {
        const { solver } = new FullBikeLiveStepper(setup, { dropHeight_m: 2 }) as any;
        for (let i = 0; i < Math.round(1.2 / dt_s); i++) solver.stepRK4(i * dt_s, dt_s);
        return (['front', 'rear'] as const).map(
          (end) => solver.getEndAccelerationStats(end).extremes.peakStroke_m as number,
        );
      };
      const ref = land(BASE_PHYSICS_DT_S / 8); // up to 128 kHz
      land(BASE_PHYSICS_DT_S).forEach((peak_m, i) => {
        expect(peak_m).toBeGreaterThan(0.03);
        expect(Math.abs(peak_m / ref[i]! - 1), `${kg} kg end ${i}`).toBeLessThan(0.002);
      });
    }
  }, 30_000);

  it('full bike on coil HBO Pos 5 matches a 32 kHz run on every course', () => {
    for (const scenarioId of ['bigDrop', 'mixedEnduro'] as const) {
      const trail = { scenarioId, riderSpeed_mps: 7.5 };
      const run = runFullBikeTrailSimulation(bike(coil(5)), trail).ends;
      const ref = runFullBikeTrailSimulation(bike(coil(5)), trail, {
        baseDt_s: 1 / 32_000,
        disableAdaptiveSubstepping: true,
      }).ends;
      for (const end of ['front', 'rear'] as const) {
        expect(
          Math.abs(run[end].kpis.peakTravelPct - ref[end].kpis.peakTravelPct),
          `${scenarioId} ${end}`,
        ).toBeLessThan(0.05);
      }
    }
  }, 30_000);

  it('the look-ahead counts 1/2 a dt^2 (N-03)', () => {
    const maxStroke_m = 0.17;
    const m = { ...createEndMotion(), tyreDefl_m: 0.03, shaftVel_mps: 1 };
    // 0.1 mm short of the stiff zone: 1 m/s alone covers 1 mm, so start 1.1 mm out
    m.stroke_m = 0.78 * maxStroke_m - 0.0011;
    expect(selectZoneTicks(m, maxStroke_m, BASE_PHYSICS_DT_S)).toBe(MAX_SUBSTEPS);
    m.shaftAcc_mps2 = 400; // adds 0.2 mm
    expect(selectZoneTicks(m, maxStroke_m, BASE_PHYSICS_DT_S)).toBeLessThan(MAX_SUBSTEPS);
  });

  it('refers shaft damping to the wheel by 1 / MR^2', () => {
    const port = createSuspensionShaftPort(coil(3), 'dynamic');
    const m = { ...createEndMotion(), stroke_m: 0.02, shaftVel_mps: 0.3 };
    const direct = boundWheelDamping_Ns_m(port, m, 1e-4);
    expect(boundWheelDamping_Ns_m(port, { ...m, motionRatio: 0.5 }, 1e-4)).toBeCloseTo(4 * direct, 6);
  });
});

describe('G-2.5b — bottom-outs and peaks come from every integration step (#166)', () => {
  it('counts a bottom-out that the 500 Hz slab misses', () => {
    const tuning = coil(1);
    const trail = { scenarioId: 'squareEdgeHits', riderSpeed_mps: 10.75 } as const;
    const { kpis, slab, staticSag } = runTrailSimulation(tuning, trail);
    expect(slab.sampleRate_Hz).toBe(500);
    const aliased = computeRunKpis(slab, staticSag, SUSPENSION_MODELS.superDeluxeCoil.maxStroke_m, [
      [0, 1],
    ]);
    expect(aliased.bottomOutCount).toBe(0);
    expect(kpis.bottomOutCount).toBe(1);
    expect(kpis.peakTravelPct).toBeGreaterThan(98);
    expect(kpis.peakTravelPct).toBeGreaterThan(aliased.peakTravelPct);
  });

  it('peaks do not depend on the output rate, single end or full bike', () => {
    const trail = { scenarioId: 'squareEdgeHits', riderSpeed_mps: 12 } as const;
    const pick = (k: RunKpiSummary) => [
      k.peakTravel_mm,
      k.peakTyreForce_N,
      k.bottomOutCount,
      k.airborneTime_s,
    ];
    const single = (sampleRate_Hz: number) =>
      pick(runTrailSimulation(coil(1), trail, { sampleRate_Hz }).kpis);
    expect(single(50)).toEqual(single(500));
    const full = (sampleRate_Hz: number) => {
      const { ends } = runFullBikeTrailSimulation(bike(coil(1)), trail, { sampleRate_Hz });
      return [...pick(ends.front.kpis), ...pick(ends.rear.kpis)];
    };
    expect(full(50)).toEqual(full(500));
  });
});

describe('G-2.5c — structure, OEM data and course fixes', () => {
  it('#162: the 12.7 mm shaft gives 175 N of gas force', () => {
    const { spring } = SUSPENSION_MODELS.superDeluxeCoil;
    if (spring.type !== 'coil') throw new Error('expected a coil');
    expect(spring.damperShaftDiameter_mm).toBe(12.7);
    // Below the preload the coil is loose, so only the gas pushes
    expect(createCoilSpringModel(spring, 350, 2).evaluate(-0.004)).toBeCloseTo(174.7, 1);
  });

  it('T-12: the climb switch adds a compression platform, leaves rebound alone and is RC2T only', () => {
    const open = createSuspensionShaftPort({ ...coil(), climbSwitch: 'open' }, 'dynamic');
    const unset = createSuspensionShaftPort(coil(), 'dynamic');
    const firm = createSuspensionShaftPort({ ...coil(), climbSwitch: 'threshold' }, 'dynamic');
    const at = (port: typeof open, v: number) => port.evaluateShaftForces(0.02, v, 0).total_N;
    for (const v of [-1, -0.05, 0, 0.05, 1]) expect(at(unset, v)).toBe(at(open, v));
    for (const v of [-1, -0.05, 0]) expect(at(firm, v)).toBe(at(open, v));
    expect(at(firm, 0.05) - at(open, 0.05)).toBeGreaterThan(500);
    // The platform blows off: a hard hit gets the same extra force, not more
    expect(at(firm, 3) - at(open, 3)).toBeCloseTo(600, 3);

    const x2 = getDefaultTuningForPlatform('floatX2', 75);
    const spec = getDamperSpec('floatX2', x2.damperVariantId).damper;
    expect(resolveDamperCoefficients(spec, { ...x2, climbSwitch: 'threshold' })).toEqual(
      resolveDamperCoefficients(spec, x2),
    );
  });

  it('T-12: a changed climb switch counts as a changed bike', () => {
    const plain = bike(coil());
    const firm = bike({ ...coil(), climbSwitch: 'threshold' });
    expect(isSameBikeSetup(plain, firm)).toBe(false);
    expect(isSameBikeSetup(firm, plain)).toBe(false);
    expect(isSameBikeSetup(plain, bike(coil()))).toBe(true);
  });

  it('#163, #164: Float X2 has 18 LSC and LSR clicks and a smooth HSR curve, p in [1.0, 1.8]', () => {
    const { damper } = getDamperSpec('floatX2', 'floatX2TwinTube');
    expect([damper.lsc.maxClicksOut, damper.lsr.maxClicksOut]).toEqual([18, 18]);
    const tuning = getDefaultTuningForPlatform('floatX2', 75, 'floatX2TwinTube');
    const max = damper.hsr!.maxClicksOut;
    const c = (clicks: number) =>
      resolveDamperCoefficients(damper, { ...tuning, hsrClicksOut: clicks }).cHsr_Ns_m;
    // c = open + (closed - open) * x^p with x the closed fraction
    const x = 1 - damper.hsr!.defaultClicksOut / max;
    const p = Math.log((c(damper.hsr!.defaultClicksOut) - c(max)) / (c(0) - c(max))) / Math.log(x);
    expect(p).toBeGreaterThanOrEqual(1);
    expect(p).toBeLessThanOrEqual(1.8);
    // Every click is felt: none is worth under 2% of the range
    for (let k = 1; k <= max; k++) expect(c(k - 1) - c(k)).toBeGreaterThan(0.02 * (c(0) - c(max)));
  });

  it('no course but Braking Bumps has an external G-load: the berm cornering load is gone', () => {
    for (const id of COURSES) {
      if (id === 'brakingBumps') continue;
      for (const end of ['front', 'rear'] as const) {
        for (let d = 0; d <= 90; d += 0.25) expect(evaluateExternalG(id, d / 7.5, 7.5, end)).toBe(0);
      }
    }
  });

  it('#161: G-Outs hit windows sit at fixed distances at any speed', () => {
    for (const v of [4, 7.5, 12]) {
      const windows = getScenarioHitWindows('bermsGOuts', v).map((w) => w.map((t) => t * v));
      [9, 19.5, 33, 43.5].forEach((d, i) => expect(windows.flat()[i]).toBeCloseTo(d, 9));
    }
  });

  it('#161: the rear takes an external G-load at once, with no wheelbase delay', () => {
    const trail = { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 } as const;
    const solver = new FullBikeSolver(bike(coil()), {
      terrainMode: 'trail',
      trailConfig: trail,
      singleEndBrakingLoad: true,
    });
    const s = solver as any;
    // 0.57 and 0.6 s are on the braking ramp, before a delayed load would reach the rear
    for (const t of [0.57, 0.6, 1.2]) {
      s.evalDerivatives(s.state, t, s.k1);
      expect(s.rearExternalG, `t=${t}`).toBeLessThan(0);
      expect(s.rearExternalG, `t=${t}`).toBe(evaluateExternalG('brakingBumps', t, 7.5, 'rear'));
    }
  });

  it('#165: the air spring keeps stiffening through full travel', () => {
    const port = createSuspensionShaftPort(getDefaultTuningForPlatform('floatX2', 75), 'dynamic');
    const spring = (f: number) =>
      port.evaluateShaftForces(f * port.maxStroke_m, 0, 0).spring_N;
    expect(spring(1.0) - spring(0.995)).toBeGreaterThan(spring(0.99) - spring(0.985));
    expect(Number.isFinite(spring(1.2))).toBe(true);
  });

  it('#167: Live Dyno reports no speed while the stroke is held at its clamp', () => {
    for (const id of ['fox38', 'floatX2', 'superDeluxeCoil'] as const) {
      const max_m = SUSPENSION_MODELS[id].maxStroke_m;
      const tuning = getDefaultTuningForPlatform(id, 75);
      const stepper = new LiveSimulationStepper('liveDyno', tuning, undefined, {
        amplitude_m: max_m,
        frequency_Hz: 2,
        midStrokeBiasFraction: 0.9,
      });
      let held = 0;
      let moving = 0;
      for (let i = 0; i < 1500; i++) {
        stepper.advance(0.001);
        const { stroke_m, shaftVel_mps, dampingForce_N } = stepper.getLatestSample();
        if (stroke_m >= 0.995 * max_m) {
          held++;
          expect(shaftVel_mps).toBe(0);
          expect(dampingForce_N).toBeCloseTo(0, 9);
        } else if (shaftVel_mps !== 0) moving++;
      }
      expect(held, id).toBeGreaterThan(20);
      expect(moving, id).toBeGreaterThan(200);
    }
  });

  it('F-07: sliding the fork carries the wheel fore-aft too, m_uf / sin^2(HTA) in all', () => {
    const tuning = getDefaultTuningForPlatform('fox38', 75);
    const { hta_rad } = createKinematicsAdapterForPlatform('fox38', 'inFrame', '29er') as any;
    const sinSq = Math.sin(hta_rad ?? (63.9 * Math.PI) / 180) ** 2;
    const solver = new QuarterBikeSolver(tuning, { terrainMode: 'flatZero' });
    // Kinetic energy with the frame still and the wheel moving up at 1 m/s
    const energy = (v: number) => {
      solver.setState(5, 0, 5, v, 0);
      return solver.computeMechanicalEnergy_J(0);
    };
    const m_uf = 3.85;
    expect(energy(1) - energy(0)).toBeCloseTo((0.5 * m_uf) / sinSq, 9);

    // In free fall nothing slides, so the added inertia must not change g
    const s = solver as any;
    solver.setState(5, -1, 5 + solver.kinematics.solveWheelTravelFromStroke(0), -1, 0);
    s.solveAccelerations(0, 0, 0);
    expect(s.sprungAcc_mps2).toBeCloseTo(-GRAVITY_MPS2, 9);
    expect(s.unsprungAcc_mps2).toBeCloseTo(-GRAVITY_MPS2, 9);
  });
});
