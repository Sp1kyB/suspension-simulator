/**
 * Stage 3 verify gates (physics overhaul PR-4):
 *  - F-04 / #91: horizontal braking inertia on the sprung rider body loads the bars on brakingBumps
 *  - #91: pedalling course/controls wired through TrailRunConfig.pedalling, store, UI & RC2T climb switch
 *  - T-10 / #125: wheel rotational inertia, longitudinal slip ratio, wheelspin/skid, RK4 stability & energy decay
 *  - T-11 / #131: 27.5" F/R wheelset geometry, roll-over, unsprung mass, rotational inertia & UI selector
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAME_GEOMETRIES, getFrameGeometry } from '../../src/physics/constants/frameGeometry';
import {
  BRAKING_DECEL_G,
  CHAINRING_TEETH,
  GRAVITY_MPS2,
  REAR_COG_TEETH,
  RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  TYRE_GRIP_COEFFICIENT,
  WHEEL_INERTIA_275_KGM2,
  WHEEL_INERTIA_29_KGM2,
  WHEEL_SETUP_CHASSIS_PROFILES,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import {
  BASE_PHYSICS_DT_S,
  EIGENVALUE_STEP_LIMIT,
  FullBikeSolver,
  runFullBikeTrailSimulation,
  runTrailSimulation,
  solveStaticSag,
} from '../../src/physics/solvers';
import * as scenarios from '../../src/physics/tracks/scenarios';
import { useSimConfigStore } from '../../src/store/useSimConfigStore';
import { playbackController } from '../../src/telemetry/playbackController';
import type {
  BikeSetupTuning,
  TelemetrySampleCursor,
  WheelSetupId,
} from '../../src/types/contracts';
import { brakedFrontGain } from '../helpers/brakedFront';
import { KpiTelemetryStrip } from '../../src/ui/KpiTelemetryStrip';
import { TopControlBar } from '../../src/ui/TopControlBar';
import { TransportAndLiveBar } from '../../src/ui/TransportAndLiveBar';
import { installMinimalDomShim } from '../helpers/minimalDomShim';

const setupFor = (
  wheelSetup: WheelSetupId = '29er',
  rearId: 'floatX2' | 'superDeluxeCoil' = 'floatX2',
): BikeSetupTuning => ({
  front: { ...getDefaultTuningForPlatform('fox38', 75, 'gripX2'), wheelSetup },
  rear: { ...getDefaultTuningForPlatform(rearId, 75), wheelSetup },
});

function createCursor(): TelemetrySampleCursor {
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

function findAll(node: any, match: (el: any) => boolean, out: any[] = []): any[] {
  if (node.nodeType === 1 && match(node)) out.push(node);
  for (const child of node.childNodes) findAll(child, match, out);
  return out;
}

function reactProps(node: any): any {
  return node[Object.keys(node).find((k) => k.startsWith('__reactProps$'))!];
}

afterEach(() => vi.restoreAllMocks());

describe('G-3a — Rider horizontal braking inertia loads the bars (F-04 / #91)', () => {
  it('increases elastic and total handlebar arm load above static F_arm0 across the brakingBumps zone', () => {
    const setup = setupFor('29er', 'floatX2');
    const solver = new FullBikeSolver(setup, {
      terrainMode: 'trail',
      trailConfig: { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 },
    });
    const rp = solver.riderBodyParams!;
    expect(RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M).toBeGreaterThan(0);

    let sumArm_N = 0;
    let sumElasticArm_N = 0;
    let minElasticArm_N = Infinity;
    let sumLeg_N = 0;
    let count = 0;

    // Braking bumps span d = 4.0..13.9 m -> t = 0.533..1.853 s at 7.5 m/s
    for (let i = 0; i < 2400; i++) {
      const t_s = i * BASE_PHYSICS_DT_S;
      solver.stepRK4(t_s, BASE_PHYSICS_DT_S);
      if (t_s >= 0.6 && t_s <= 1.8) {
        const scratch = (solver as any).riderForceScratch;
        const elasticArm_N = rp.fArm0_N - rp.kArm_N_m * scratch.deltaArm_m;
        sumArm_N += scratch.fArm_N;
        sumElasticArm_N += elasticArm_N;
        minElasticArm_N = Math.min(minElasticArm_N, elasticArm_N);
        sumLeg_N += scratch.fLeg_N;
        count++;
      }
    }

    const meanArm_N = sumArm_N / count;
    const meanElasticArm_N = sumElasticArm_N / count;
    const meanLeg_N = sumLeg_N / count;

    // Previously F_arm dropped from 51.2 N static to 46.3 N (-4.4 N tensile min); now braking pitches
    // the rider onto the bars (+30+ N above static) and unloads the pedals correspondingly.
    expect(meanArm_N).toBeGreaterThan(rp.fArm0_N + 25);
    expect(meanElasticArm_N).toBeGreaterThan(rp.fArm0_N + 25);
    expect(minElasticArm_N).toBeGreaterThan(0);
    expect(meanLeg_N).toBeLessThan(rp.fLeg0_N - 25);
  });

  it('conserves exact front/rear tyre weight transfer over the dived wheelbase under steady flat-ground braking', () => {
    vi.spyOn(scenarios, 'sampleTerrainInto').mockImplementation((_id, _t, _v, _end, _w, out) => {
      out.elevation_m = 0;
      out.velocity_mps = 0;
      out.externalG = 0;
    });

    const runSteady = (decel_g: number) => {
      vi.spyOn(scenarios, 'evaluateBrakingDecel_g').mockReturnValue(decel_g);
      const solver = new FullBikeSolver(setupFor('29er'), {
        terrainMode: 'trail',
        trailConfig: { scenarioId: 'brakingBumps', riderSpeed_mps: 7.5 },
      });
      for (let i = 0; i < 8000; i++) {
        solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
      }
      const front = createCursor();
      const rear = createCursor();
      solver.writeEndTelemetrySample('front', front);
      solver.writeEndTelemetrySample('rear', rear);
      return {
        front,
        rear,
        pitch_rad: solver.getState()[1]!,
        fArm_N: (solver as any).riderForceScratch.fArm_N as number,
        fArm0_N: solver.riderBodyParams!.fArm0_N,
        rp: solver.riderBodyParams!,
      };
    };

    const rest = runSteady(0);
    const braked = runSteady(BRAKING_DECEL_G);
    const chassis = WHEEL_SETUP_CHASSIS_PROFILES['29er'];
    const totalMass_kg = 75 + 3.5 + chassis.bikeMass_kg;
    const brakeForce_N = BRAKING_DECEL_G * totalMass_kg * GRAVITY_MPS2;
    const expectedTransfer_N = brakedFrontGain(
      rest.front,
      braked.front,
      braked.pitch_rad,
      brakeForce_N,
    ).gain_N;

    expect(Math.abs(braked.front.tyreForce_N - rest.front.tyreForce_N - expectedTransfer_N)).toBeLessThan(1.5);
    expect(Math.abs(rest.rear.tyreForce_N - braked.rear.tyreForce_N - expectedTransfer_N)).toBeLessThan(1.5);

    // Steady-state bar load gain matches rider inertial moment / contact span:
    // deltaF_arm = (m_d / m_total) * F_brake * h_torso / (x_bar - x_pedal)
    const contactSpan_m = braked.rp.bArm_m - braked.rp.bLeg_m;
    const expectedArmGain_N =
      ((braked.rp.mD_kg / totalMass_kg) * brakeForce_N * RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M) /
      contactSpan_m;
    expect(braked.fArm_N - rest.fArm_N).toBeCloseTo(expectedArmGain_N, 0);
  });
});

describe('G-3b — Pedalling TrailRunConfig, anti-squat, climb switch & UI controls (#91)', () => {
  it('wires TrailRunConfig.pedalling into runFullBikeTrailSimulation and reduces pedal bob with RC2T Threshold climb switch', () => {
    const baseCoil = setupFor('29er', 'superDeluxeCoil');
    const firmCoil: BikeSetupTuning = {
      front: baseCoil.front,
      rear: { ...baseCoil.rear, climbSwitch: 'threshold' },
    };

    // Smooth roller course with 75 N*m crank torque at 85 rpm
    const coast = runFullBikeTrailSimulation(baseCoil, {
      scenarioId: 'bermsGOuts',
      riderSpeed_mps: 6.0,
    });
    const pedalledOpen = runFullBikeTrailSimulation(baseCoil, {
      scenarioId: 'bermsGOuts',
      riderSpeed_mps: 6.0,
      pedalling: { meanCrankTorque_Nm: 75, cadence_rpm: 85 },
    });
    const pedalledThreshold = runFullBikeTrailSimulation(firmCoil, {
      scenarioId: 'bermsGOuts',
      riderSpeed_mps: 6.0,
      pedalling: { meanCrankTorque_Nm: 75, cadence_rpm: 85 },
    });

    // Pedalling produces positive longitudinal drive slip on the rear tyre and unloads the front fork
    let maxRearSlip = -Infinity;
    let sumCoastForkPct = 0;
    let sumPedalForkPct = 0;
    for (let i = 0; i < pedalledOpen.ends.rear.slab.sampleCount; i++) {
      maxRearSlip = Math.max(maxRearSlip, pedalledOpen.ends.rear.slab.tyreSlipRatio[i]!);
      sumCoastForkPct += coast.ends.front.slab.strokePct[i]!;
      sumPedalForkPct += pedalledOpen.ends.front.slab.strokePct[i]!;
    }
    expect(maxRearSlip).toBeGreaterThan(0.01);
    expect(sumPedalForkPct / pedalledOpen.ends.front.slab.sampleCount).toBeLessThan(
      sumCoastForkPct / coast.ends.front.slab.sampleCount - 0.5,
    );

    // Under deeper rear sag (e.g. a steep seated climb / soft coil where anti-squat drops below 100%,
    // e.g. 115 kg rider on 300 lb/in coil), pedalling excites multi-millimetre pedal bob that the RC2T
    // Threshold climb switch strongly suppresses compared to Open.
    const measurePedalBob = (climbSwitch: 'open' | 'threshold') => {
      const softClimbSetup: BikeSetupTuning = {
        front: { ...baseCoil.front, riderMass_kg: 115 },
        rear: {
          ...baseCoil.rear,
          riderMass_kg: 115,
          coilRate_lbIn: 300,
          climbSwitch,
        },
      };
      const s = new FullBikeSolver(softClimbSetup, {
        terrainMode: 'flatZero',
        pedalling: { meanCrankTorque_Nm: 110, cadence_rpm: 80 },
      });
      for (let i = 0; i < 4000; i++) s.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
      let minStroke_mm = Infinity;
      let maxStroke_mm = -Infinity;
      let sumSqCompVel = 0;
      let n = 0;
      const cur = createCursor();
      for (let i = 4000; i < 7000; i++) {
        s.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
        s.writeEndTelemetrySample('rear', cur);
        minStroke_mm = Math.min(minStroke_mm, cur.stroke_m * 1000);
        maxStroke_mm = Math.max(maxStroke_mm, cur.stroke_m * 1000);
        if (cur.shaftVel_mps > 0) sumSqCompVel += cur.shaftVel_mps * cur.shaftVel_mps;
        n++;
      }
      return {
        swing_mm: maxStroke_mm - minStroke_mm,
        rmsCompVel_mps: Math.sqrt(sumSqCompVel / n),
      };
    };

    const bobOpen = measurePedalBob('open');
    const bobFirm = measurePedalBob('threshold');
    expect(bobOpen.swing_mm).toBeGreaterThan(1.0);
    expect(bobFirm.swing_mm).toBeLessThan(0.65 * bobOpen.swing_mm);
    expect(bobFirm.rmsCompVel_mps).toBeLessThan(0.65 * bobOpen.rmsCompVel_mps);
    void pedalledThreshold;
  });

  it('exposes Pedal Torque & Cadence sliders in TransportAndLiveBar and flags pedalling mismatches against Baseline A', () => {
    const restoreDom = installMinimalDomShim();
    const initial = useSimConfigStore.getState();
    const container: any = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      useSimConfigStore.setState(initial, true);
      root.render(
        <>
          <TransportAndLiveBar />
          <KpiTelemetryStrip />
        </>,
      );
    });

    const byLabel = (label: string) =>
      findAll(container, (el) => el.getAttribute('aria-label') === label)[0];

    // Default coasting: Pedal Torque = 0, Cadence slider hidden
    expect(useSimConfigStore.getState().trail.pedalling).toBeUndefined();
    expect(byLabel('Pedal Torque')).toBeDefined();
    expect(byLabel('Pedal Cadence')).toBeUndefined();

    // Baseline A pinned while coasting
    const baseRun = runTrailSimulation(
      useSimConfigStore.getState().tuning,
      useSimConfigStore.getState().trail,
    );
    act(() => {
      const { tuning, trail } = useSimConfigStore.getState();
      playbackController.ingestTrailRun({ ...baseRun, tuning, trail });
      useSimConfigStore.getState().setRunResult({
        ...baseRun,
        context: {
          platformId: tuning.platformId,
          scenarioId: trail.scenarioId,
          riderSpeed_mps: trail.riderSpeed_mps,
          rigMode: tuning.rigMode,
        },
      });
      useSimConfigStore.getState().pinBaseline();
    });

    // Drag Pedal Torque -> 80 N*m: Cadence slider appears and Baseline A reports pedalling mismatch
    act(() => {
      reactProps(byLabel('Pedal Torque')).onChange({ target: { value: '80' } });
    });
    expect(useSimConfigStore.getState().trail.pedalling).toEqual({
      meanCrankTorque_Nm: 80,
      cadence_rpm: 80,
    });
    expect(byLabel('Pedal Cadence')).toBeDefined();
    expect(container.textContent).toContain('pedalling');

    // Adjust Cadence -> 95 rpm, then return Torque -> 0 to restore Coast
    act(() => {
      reactProps(byLabel('Pedal Cadence')).onChange({ target: { value: '95' } });
    });
    expect(useSimConfigStore.getState().trail.pedalling?.cadence_rpm).toBe(95);

    act(() => {
      reactProps(byLabel('Pedal Torque')).onChange({ target: { value: '0' } });
    });
    expect(useSimConfigStore.getState().trail.pedalling).toBeUndefined();
    expect(byLabel('Pedal Cadence')).toBeUndefined();

    act(() => {
      root.unmount();
      useSimConfigStore.setState(initial, true);
    });
    restoreDom();
  });
});

describe('G-3c — Wheel spin, longitudinal slip, RK4 stability & energy conservation (T-10 / #125)', () => {
  it('populates free-rolling omega = v / R, negative braking slip, airborne wheelspin flare, and heavy-braking lock-up', () => {
    const setup = setupFor('29er', 'floatX2');
    const speed_mps = 7.5;
    const rWheel_m = WHEEL_SETUP_CHASSIS_PROFILES['29er'].rearWheelRadius_m;
    const freeOmega_radps = speed_mps / rWheel_m;

    // 1. Free-rolling start and negative braking slip on brakingBumps
    const braked = runFullBikeTrailSimulation(setup, {
      scenarioId: 'brakingBumps',
      riderSpeed_mps: speed_mps,
    });
    expect(braked.ends.front.slab.wheelOmega_radps[0]).toBeCloseTo(freeOmega_radps, 4);
    expect(braked.ends.rear.slab.wheelOmega_radps[0]).toBeCloseTo(freeOmega_radps, 4);
    expect(braked.ends.front.slab.tyreSlipRatio[0]).toBeCloseTo(0, 6);

    let minFrontSlip = 0;
    let minRearSlip = 0;
    for (let i = 0; i < braked.ends.front.slab.sampleCount; i++) {
      const t = braked.ends.front.slab.time_s[i]!;
      if (t >= 0.6 && t <= 1.8) {
        minFrontSlip = Math.min(minFrontSlip, braked.ends.front.slab.tyreSlipRatio[i]!);
        minRearSlip = Math.min(minRearSlip, braked.ends.rear.slab.tyreSlipRatio[i]!);
      }
    }
    expect(minFrontSlip).toBeLessThan(-0.04);
    expect(minRearSlip).toBeLessThan(-0.03);

    // 2. Pedalling across Big Drop: rear wheel spins up while airborne up to (and not past)
    // the geared freehub target speed, then pulls back to grip on landing
    const pedalledDrop = runFullBikeTrailSimulation(setup, {
      scenarioId: 'bigDrop',
      riderSpeed_mps: speed_mps,
      pedalling: { meanCrankTorque_Nm: 110, cadence_rpm: 95 },
    });
    let maxAirborneOmega = 0;
    let maxAirborneSlip = 0;
    for (let i = 0; i < pedalledDrop.ends.rear.slab.sampleCount; i++) {
      if (pedalledDrop.ends.rear.slab.tyreForce_N[i]! <= 1e-3) {
        maxAirborneOmega = Math.max(maxAirborneOmega, pedalledDrop.ends.rear.slab.wheelOmega_radps[i]!);
        maxAirborneSlip = Math.max(maxAirborneSlip, pedalledDrop.ends.rear.slab.tyreSlipRatio[i]!);
      }
    }
    // 95 rpm at 7.5 m/s selects the 14T cassette cog -> target omega ~22.74 rad/s (+2.58 rad/s flare)
    const targetAirOmega = (((95 * 2 * Math.PI) / 60) * CHAINRING_TEETH) / 14;
    expect(maxAirborneOmega).toBeGreaterThan(freeOmega_radps + 2.0);
    expect(maxAirborneOmega).toBeLessThanOrEqual(targetAirOmega + 1e-2);
    expect(maxAirborneSlip).toBeGreaterThan(0.10);
    // Settles back near rolling speed after landing
    const finalRearOmega = pedalledDrop.ends.rear.slab.wheelOmega_radps.at(-1)!;
    expect(finalRearOmega).toBeLessThan(maxAirborneOmega - 2.0);

    // 3. Panic over-braking (> 1.2x static grip) locks the wheel toward omega = 0 without spinning backward
    vi.spyOn(scenarios, 'sampleTerrainInto').mockImplementation((_id, _t, _v, _end, _w, out) => {
      out.elevation_m = 0;
      out.velocity_mps = 0;
      out.externalG = 0;
    });
    vi.spyOn(scenarios, 'evaluateBrakingDecel_g').mockReturnValue(1.5);
    const skidSolver = new FullBikeSolver(setup, {
      terrainMode: 'trail',
      trailConfig: { scenarioId: 'brakingBumps', riderSpeed_mps: speed_mps },
    });
    for (let i = 0; i < 600; i++) {
      skidSolver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
    }
    const frontSample = createCursor();
    skidSolver.writeEndTelemetrySample('front', frontSample);
    expect(frontSample.wheelOmega_radps).toBeGreaterThanOrEqual(-1e-3);
    expect(frontSample.wheelOmega_radps).toBeLessThan(2.0);
    expect(frontSample.tyreSlipRatio).toBeLessThan(-0.85);
    expect(Math.abs(frontSample.tyreForce_N * TYRE_GRIP_COEFFICIENT)).toBeGreaterThan(200);
  });

  it('includes wheel rotational KE in computeMechanicalEnergy_J, conserves free-rolling drop energy decay, and dissipates wheelspin power cleanly', () => {
    const setup = setupFor('29er', 'floatX2');
    // 1. Free-rolling 1.2 m drop at forward ground speed 7.5 m/s: wheel KE is exact and total energy
    // decays strictly monotonically after landing without spurious slip injection.
    const vGround_mps = 7.5;
    const rWheel_m = WHEEL_SETUP_CHASSIS_PROFILES['29er'].rearWheelRadius_m;
    const freeOmega_radps = vGround_mps / rWheel_m;
    const expectedRotKe_J =
      0.5 * (WHEEL_INERTIA_29_KGM2 + WHEEL_INERTIA_29_KGM2) * freeOmega_radps * freeOmega_radps;

    const dropSpin = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: vGround_mps,
      wheelSpinEnabled: true,
    });
    const dropNoSpin = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: vGround_mps,
      wheelSpinEnabled: false,
    });
    dropSpin.initializeForDrop(1.2, 0);
    dropNoSpin.initializeForDrop(1.2, 0);
    expect(
      dropSpin.computeMechanicalEnergy_J(0, 0) - dropNoSpin.computeMechanicalEnergy_J(0, 0),
    ).toBeCloseTo(expectedRotKe_J, 8);

    const tImpact_s = Math.sqrt((2 * 1.2) / GRAVITY_MPS2);
    let prevDropE_J = Infinity;
    let maxDropRise_J = 0;
    for (let i = 0; i < 1200; i++) {
      const t_s = i * BASE_PHYSICS_DT_S;
      dropSpin.stepRK4(t_s, BASE_PHYSICS_DT_S);
      if (dropSpin.getTime_s() > tImpact_s + 0.02) {
        const e_J = dropSpin.computeMechanicalEnergy_J(0, 0);
        maxDropRise_J = Math.max(maxDropRise_J, e_J - prevDropE_J);
        prevDropE_J = e_J;
      }
    }
    expect(maxDropRise_J).toBeLessThan(1e-6);

    // 2. Pre-spun wheels (25 rad/s) touching stationary ground: wheel rotational KE decays strictly
    // monotonically to zero as tyre slip dissipates spin, while accounting for the external pitch work
    // of the horizontal ground reaction on the stationary frame.
    const solver = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: 0,
    });
    const frontSag = solveStaticSag(setup.front);
    const rearSag = solveStaticSag(setup.rear);
    solver.initializeAtStaticEquilibrium(frontSag, rearSag, 0);

    const state = Float64Array.from(solver.getState());
    const omega0 = 25.0;
    state[12] = omega0;
    state[13] = omega0;
    solver.setState(state, 0);

    let prevWheelKe_J =
      0.5 * (WHEEL_INERTIA_29_KGM2 + WHEEL_INERTIA_29_KGM2) * omega0 * omega0;
    let maxWheelKeRise_J = 0;
    let activeSpinBoundChecked = false;
    for (let i = 0; i < 600; i++) {
      solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
      if (i === 0) {
        // Check substep eigenvalue guard during active wheel spin-down (while omega is large & loaded)
        const activeBoundLambda = (solver as any).boundEigenvalue(BASE_PHYSICS_DT_S / 16) as number;
        expect(activeBoundLambda).toBeGreaterThan(0);
        expect(activeBoundLambda * (BASE_PHYSICS_DT_S / 16)).toBeLessThanOrEqual(
          EIGENVALUE_STEP_LIMIT,
        );
        activeSpinBoundChecked = true;
      }
      const y = solver.getState();
      const wheelKe_J =
        0.5 * WHEEL_INERTIA_29_KGM2 * y[12]! * y[12]! +
        0.5 * WHEEL_INERTIA_29_KGM2 * y[13]! * y[13]!;
      maxWheelKeRise_J = Math.max(maxWheelKeRise_J, wheelKe_J - prevWheelKe_J);
      prevWheelKe_J = wheelKe_J;
    }
    expect(activeSpinBoundChecked).toBe(true);
    expect(maxWheelKeRise_J).toBeLessThan(1e-9);
    expect(prevWheelKe_J).toBeLessThan(1e-3);
    expect(Math.abs(solver.getState()[12]!)).toBeLessThan(0.05);
    expect(Math.abs(solver.getState()[13]!)).toBeLessThan(0.05);

    // Confirm airborne pedalling transfers equal-and-opposite angular momentum to the frame
    // (nose-up pitch reaction) and freehub delivers strictly zero torque once wheel outruns cog.
    const airSolver = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: 7.5,
      riderEnabled: false,
      pedalling: { meanCrankTorque_Nm: 80, cadence_rpm: 80 },
    });
    const airState = Float64Array.from(airSolver.getState());
    airState[0] = 3.0; // high above ground (pure free fall)
    airState[2] = 3.0;
    airState[3] = 3.0;
    airState[12] = 0;
    airState[13] = 0;
    airSolver.setState(airState, 0);
    for (let i = 0; i < 400; i++) {
      airSolver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
    }
    const afterAir = airSolver.getState();
    const wheelAngMom = WHEEL_INERTIA_29_KGM2 * afterAir[13]!;
    expect(wheelAngMom).toBeGreaterThan(1.0);
    // Nose-up pitch (+thetaB) and angular velocity (+omegaB) must oppose forward (+CW) wheel spin
    expect(afterAir[1]!).toBeGreaterThan(0.01);
    expect(afterAir[7]!).toBeGreaterThan(0.05);

    // Freehub strictly disengages (0 N*m) when rear wheel outruns the selected cog's target omega
    const cogTeeth = (airSolver as any).driveCogTeeth as number;
    const targetOmega = (((80 * 2 * Math.PI) / 60) * CHAINRING_TEETH) / cogTeeth;
    const torqueBelow = (airSolver as any).rearDriveTorque_Nm(0.1875, 0.5 * targetOmega) as number;
    const torqueAbove = (airSolver as any).rearDriveTorque_Nm(0.1875, targetOmega * 1.001) as number;
    expect(torqueBelow).toBeGreaterThan(10);
    expect(torqueAbove).toBe(0);

    // Stationary Live Drop (groundSpeed = 0, omega = 0, no brake/pedal) must not trigger wheel-spin eigenvalue inflation
    const dropSolverWithSpin = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: 0,
      wheelSpinEnabled: true,
    });
    const dropSolverNoSpin = new FullBikeSolver(setup, {
      terrainMode: 'flatZero',
      groundSpeed_mps: 0,
      wheelSpinEnabled: false,
    });
    dropSolverWithSpin.initializeAtStaticEquilibrium(frontSag, rearSag, 0);
    dropSolverNoSpin.initializeAtStaticEquilibrium(frontSag, rearSag, 0);
    const dropLambdaSpin = (dropSolverWithSpin as any).boundEigenvalue(BASE_PHYSICS_DT_S) as number;
    const dropLambdaNoSpin = (dropSolverNoSpin as any).boundEigenvalue(BASE_PHYSICS_DT_S) as number;
    expect(dropLambdaSpin).toBe(dropLambdaNoSpin);
  });

  it('keeps the substep guard on down to zero wheel speed, so a spun wheel on a stationary bike settles without jitter (#177)', () => {
    const setup = setupFor('29er', 'floatX2');
    const spunSolver = (omegaF_radps: number, omegaR_radps: number): FullBikeSolver => {
      const solver = new FullBikeSolver(setup, { terrainMode: 'flatZero', groundSpeed_mps: 0 });
      solver.initializeAtStaticEquilibrium(solveStaticSag(setup.front), solveStaticSag(setup.rear), 0);
      const state = Float64Array.from(solver.getState());
      state[12] = omegaF_radps;
      state[13] = omegaR_radps;
      solver.setState(state, 0);
      return solver;
    };
    // Each end on its own, under a 1 kN landing load: a barely turning wheel is as stiff as a fast one
    const loaded = spunSolver(0, 0) as any;
    loaded.stepRK4(0, BASE_PHYSICS_DT_S);
    loaded.frontEval.tyreForce_N = 1000;
    loaded.rearEval.tyreForce_N = 1000;
    const bound = (omegaF_radps: number, omegaR_radps: number): number => {
      loaded.state[12] = omegaF_radps;
      loaded.state[13] = omegaR_radps;
      return loaded.boundEigenvalue(BASE_PHYSICS_DT_S) as number;
    };
    const restBound = bound(0, 0);
    expect(bound(25, 0)).toBeGreaterThan(restBound);
    expect(bound(0, 25)).toBeGreaterThan(restBound);
    expect(bound(1e-7, 0)).toBe(bound(25, 0));
    expect(bound(0, 1e-7)).toBe(bound(0, 25));
    loaded.wheelSpinEnabled = false;
    expect(restBound).toBe(bound(0, 0));

    for (const [omegaF_radps, omegaR_radps] of [[25, 0], [0, 25], [25, 25]] as const) {
      const solver = spunSolver(omegaF_radps, omegaR_radps);
      let prevF_radps: number = omegaF_radps;
      let prevR_radps: number = omegaR_radps;
      let maxRise_radps = 0;
      for (let i = 0; i < 100; i++) {
        solver.stepRK4(i * BASE_PHYSICS_DT_S, BASE_PHYSICS_DT_S);
        const absF_radps = Math.abs(solver.getState()[12]!);
        const absR_radps = Math.abs(solver.getState()[13]!);
        maxRise_radps = Math.max(maxRise_radps, absF_radps - prevF_radps, absR_radps - prevR_radps);
        prevF_radps = absF_radps;
        prevR_radps = absR_radps;
      }
      expect(maxRise_radps).toBeLessThan(1e-9);
      expect(prevF_radps).toBeLessThan(1e-9);
      expect(prevR_radps).toBeLessThan(1e-9);
    }
  });
});

describe('G-3d — 27.5" F/R wheelset geometry, physics & UI selector (T-11 / #131)', () => {
  it('defines consistent 27.5" F/R geometry, lighter unsprung mass, lower wheel inertia, sharper front roll-over, and faster free-rolling spin', () => {
    const g29 = getFrameGeometry('29er');
    const gMx = getFrameGeometry('mullet');
    const g275 = getFrameGeometry('27.5');
    const p29 = WHEEL_SETUP_CHASSIS_PROFILES['29er'];
    const pMx = WHEEL_SETUP_CHASSIS_PROFILES.mullet;
    const p275 = WHEEL_SETUP_CHASSIS_PROFILES['27.5'];

    // Both 27.5" wheels are 353 mm radius, preserving 344 mm unloaded BB height and 63.9 deg HTA
    expect(g275.frontWheelRadius_mm).toBe(353);
    expect(g275.rearWheelRadius_mm).toBe(353);
    expect(g275.rearWheelRadius_mm - g275.pAxle0.y).toBeCloseTo(344, 9);
    expect(g275.hta_deg).toBe(63.9);
    expect(g275.wheelbase_mm).toBeLessThan(g29.wheelbase_mm);

    // Mass and rotational inertia hierarchy: 27.5 < mullet < 29er
    expect(p275.bikeMass_kg).toBeLessThan(pMx.bikeMass_kg);
    expect(pMx.bikeMass_kg).toBeLessThan(p29.bikeMass_kg);
    expect(p275.unsprungMassFront_kg).toBeLessThan(p29.unsprungMassFront_kg);
    expect(p275.unsprungMassRear_kg).toBe(pMx.unsprungMassRear_kg);
    expect(p275.wheelInertiaFront_kgm2).toBe(WHEEL_INERTIA_275_KGM2);
    expect(p275.wheelInertiaRear_kgm2).toBe(WHEEL_INERTIA_275_KGM2);
    expect(WHEEL_INERTIA_275_KGM2).toBeLessThan(WHEEL_INERTIA_29_KGM2);

    // Smaller 27.5" front wheel rises more sharply over a square edge than the 29" front wheel
    let maxVel29 = 0;
    let maxVel275 = 0;
    for (let t = 0.55; t <= 0.75; t += 0.0005) {
      maxVel29 = Math.max(
        maxVel29,
        scenarios.sampleTerrain('squareEdgeHits', t, 7.5, 'front', '29er').velocity_mps,
      );
      maxVel275 = Math.max(
        maxVel275,
        scenarios.sampleTerrain('squareEdgeHits', t, 7.5, 'front', '27.5').velocity_mps,
      );
    }
    expect(maxVel275).toBeGreaterThan(maxVel29 + 0.1);

    // At 7.5 m/s, both 27.5" wheels spin faster (v / 0.353 = 21.25 rad/s) than 29" wheels (20.16 rad/s)
    const run29 = runFullBikeTrailSimulation(setupFor('29er'), {
      scenarioId: 'squareEdgeHits',
      riderSpeed_mps: 7.5,
    });
    const run275 = runFullBikeTrailSimulation(setupFor('27.5'), {
      scenarioId: 'squareEdgeHits',
      riderSpeed_mps: 7.5,
    });
    expect(run275.ends.front.slab.wheelOmega_radps[0]!).toBeCloseTo(7.5 / 0.353, 4);
    expect(run275.ends.rear.slab.wheelOmega_radps[0]!).toBeCloseTo(7.5 / 0.353, 4);
    expect(run275.ends.front.slab.wheelOmega_radps[0]!).toBeGreaterThan(
      run29.ends.front.slab.wheelOmega_radps[0]! + 1.0,
    );
    expect(Object.keys(FRAME_GEOMETRIES)).toEqual(['29er', 'mullet', '27.5']);
    expect(gMx.frontWheelRadius_mm).toBe(372);
  });

  it('switches cleanly to 27.5" in TopControlBar and pins a 27.5" Baseline A label', () => {
    const restoreDom = installMinimalDomShim();
    const initial = useSimConfigStore.getState();
    const container: any = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      useSimConfigStore.setState(initial, true);
      root.render(<TopControlBar />);
    });

    const wheelGroup = findAll(
      container,
      (el) => el.getAttribute('aria-label') === 'Wheel Setup',
    )[0];
    const buttons = findAll(wheelGroup, (el) => el.tagName === 'BUTTON');
    expect(buttons.map((b) => b.textContent)).toEqual(['29er', 'Mullet', '27.5"']);

    act(() => {
      reactProps(buttons[2]).onClick();
    });
    expect(useSimConfigStore.getState().tuning.wheelSetup).toBe('27.5');
    expect(String(reactProps(buttons[2])['aria-pressed'])).toBe('true');

    const { tuning, trail } = useSimConfigStore.getState();
    const res = runTrailSimulation(tuning, trail);
    act(() => {
      playbackController.ingestTrailRun({ ...res, tuning, trail });
      useSimConfigStore.getState().pinBaseline();
    });
    expect(useSimConfigStore.getState().pinnedBaselineLabel).toContain('27.5"');
    expect(useSimConfigStore.getState().pinnedBaselineWheelSetup).toBe('27.5');

    // Suppress unused constant lint
    void SUSPENSION_MODELS;
    void TRAIL_SCENARIOS;
    void CHAINRING_TEETH;
    void REAR_COG_TEETH;

    act(() => {
      root.unmount();
      useSimConfigStore.setState(initial, true);
    });
    restoreDom();
  });
});
