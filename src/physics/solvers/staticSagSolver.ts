/**
 * Isothermal Static Sag Root-Finder, Unloaded Top-Out Equilibrium & Static Curves (M2-06)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §0.5, §2.2, §2.5, §2.8
 */

import type {
  StaticCurveData,
  StaticSagResult,
  SuspensionTuningParams,
} from '../../types/contracts';
import {
  createSuspensionShaftPort,
  evaluateEndStopForce,
  solveSagStroke_m,
  solveStaticTyreDeflection,
} from '../components';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  WHEEL_SETUP_CHASSIS_PROFILES,
  computeSprungMass_kg,
  getUnsprungMass_kg,
} from '../constants/oemSpecs';
import { createKinematicsAdapterForPlatform } from '../kinematics';

const BISECTION_ITERATIONS = 60;
const STATIC_CURVE_SAMPLES = 129;

/**
 * Solve isothermal (gamma_static = 1.0) static equilibrium sag and the matching chassis pose.
 */
export function solveStaticSag(tuning: SuspensionTuningParams): StaticSagResult {
  const model = SUSPENSION_MODELS[tuning.platformId];
  const chassis = WHEEL_SETUP_CHASSIS_PROFILES[tuning.wheelSetup];
  const kinematics = createKinematicsAdapterForPlatform(
    tuning.platformId,
    tuning.rigMode,
    tuning.wheelSetup,
  );
  const shaftPort = createSuspensionShaftPort(tuning, 'static');

  const mS_kg = computeSprungMass_kg(model.end, tuning.riderMass_kg, tuning.wheelSetup);
  const mU_kg = getUnsprungMass_kg(model.end, tuning.wheelSetup);
  const kTyre_N_m =
    model.end === 'front' ? chassis.tyreStiffnessFront_N_m : chassis.tyreStiffnessRear_N_m;

  const staticSag_m = solveSagStroke_m(tuning, (s_m) =>
    shaftPort.evaluateSpringOnly(s_m, 'static'),
  );
  const staticSagPct = (staticSag_m / model.maxStroke_m) * 100;
  const kinAtSag = kinematics.solveFromStroke(staticSag_m, 0, false);
  const wheelSag_m = kinematics.solveWheelTravelFromStroke(staticSag_m);

  const staticTyreDefl_m = solveStaticTyreDeflection((mS_kg + mU_kg) * GRAVITY_MPS2, kTyre_N_m);
  const eqUnsprungZ_m = -staticTyreDefl_m;
  const eqSprungZ_m = eqUnsprungZ_m - wheelSag_m;
  const eqShaftForce_N =
    shaftPort.evaluateSpringOnly(staticSag_m, 'static') +
    evaluateEndStopForce(staticSag_m, 0, model.endStops, model.maxStroke_m);

  return {
    staticSag_m,
    staticSagPct,
    wheelSag_m,
    eqSprungZ_m,
    eqUnsprungZ_m,
    eqShaftForce_N,
    motionRatioAtSag: kinAtSag.motionRatio,
  };
}

/**
 * Solve unloaded top-out equilibrium stroke s_topout <= 0 for Live Drop airborne initialization (§2.2):
 *   F_spring_dyn(s_topout) + F_to(s_topout, 0) = 0
 */
export function solveUnloadedTopOutStroke(tuning: SuspensionTuningParams): number {
  const model = SUSPENSION_MODELS[tuning.platformId];
  const shaftPort = createSuspensionShaftPort(tuning, 'dynamic');

  const residual = (s_m: number): number =>
    shaftPort.evaluateSpringOnly(s_m, 'dynamic') +
    evaluateEndStopForce(s_m, 0, model.endStops, model.maxStroke_m);

  let lo = -0.015;
  // Springs push outward at s = 0, so the top-out root is at s <= 0. Searching above 0 could find a
  // second root where a sag-anchored air spring dips just past the transfer port.
  let hi = 0;
  if (residual(lo) >= 0) {
    return lo;
  }

  for (let i = 0; i < BISECTION_ITERATIONS; i++) {
    const mid = 0.5 * (lo + hi);
    if (residual(mid) < 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Sample static vs. dynamic spring curves and dual-slope damper dyno curves (129 points each)
 * for fixed-axis uPlot telemetry rendering.
 */
export function computeStaticCurves(tuning: SuspensionTuningParams): StaticCurveData {
  const model = SUSPENSION_MODELS[tuning.platformId];
  const shaftPort = createSuspensionShaftPort(tuning, 'dynamic');
  const maxStroke_m = model.maxStroke_m;
  const maxVel_mps = model.end === 'front' ? 3.5 : 1.6;

  const stroke_mm = new Float32Array(STATIC_CURVE_SAMPLES);
  const staticSpringForce_N = new Float32Array(STATIC_CURVE_SAMPLES);
  const dynamicSpringForce_N = new Float32Array(STATIC_CURVE_SAMPLES);
  const velocity_mps = new Float32Array(STATIC_CURVE_SAMPLES);
  const damperForce_N = new Float32Array(STATIC_CURVE_SAMPLES);
  const hboForceAt90Pct_N = new Float32Array(STATIC_CURVE_SAMPLES);

  const s90 = 0.9 * maxStroke_m;
  for (let i = 0; i < STATIC_CURVE_SAMPLES; i++) {
    const u = i / (STATIC_CURVE_SAMPLES - 1);
    const s_m = u * maxStroke_m;
    stroke_mm[i] = s_m * 1000;
    const fEndStop = evaluateEndStopForce(s_m, 0, model.endStops, maxStroke_m);
    staticSpringForce_N[i] = shaftPort.evaluateSpringOnly(s_m, 'static') + fEndStop;
    dynamicSpringForce_N[i] = shaftPort.evaluateSpringOnly(s_m, 'dynamic') + fEndStop;

    const v_mps = -maxVel_mps + 2 * maxVel_mps * u;
    velocity_mps[i] = v_mps;
    damperForce_N[i] = shaftPort.damperModel.evaluate(v_mps);
    hboForceAt90Pct_N[i] = shaftPort.hboModel ? shaftPort.hboModel.evaluate(s90, v_mps) : 0;
  }

  return {
    stroke_mm,
    staticSpringForce_N,
    dynamicSpringForce_N,
    velocity_mps,
    damperForce_N,
    hboForceAt90Pct_N,
  };
}
