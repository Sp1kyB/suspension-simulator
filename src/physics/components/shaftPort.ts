/**
 * Unified 1D Suspension Shaft Port (2-DOF -> 4-DOF Reusable Component Boundary) (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5, §2.6, §3.3
 */

import type {
  ShaftForceBreakdown,
  SuspensionModelSpec,
  SuspensionPlatformId,
  SuspensionShaftPort,
  SuspensionTuningParams,
} from '../../types/contracts';
import {
  GRAVITY_MPS2,
  SUSPENSION_MODELS,
  computeSprungMass_kg,
  getDamperSpec,
} from '../constants/oemSpecs';
import { createKinematicsAdapterForPlatform } from '../kinematics';
import { type AirGammaMode, type AirSpringModel, createAirSpringModel } from './airSpring';
import {
  type CoilSpringModel,
  type HboModel,
  createCoilSpringModel,
  createHboModel,
} from './coilSpring';
import { type DamperModel, createDamperModel } from './damper';
import {
  boundEndStopVelocitySlope,
  boundFrictionSlope,
  evaluateEndStopForce,
  evaluateEndStopPotentialEnergy,
  evaluateFrictionForce,
} from './endStopsAndFriction';

export interface MutableShaftForceBreakdown {
  total_N: number;
  spring_N: number;
  endStop_N: number;
  damper_N: number;
  hbo_N: number;
  friction_N: number;
  /** Velocity-independent part of `endStop_N`, for the spring-force telemetry channel. */
  endStopElastic_N: number;
}

export interface ExtendedSuspensionShaftPort extends SuspensionShaftPort {
  readonly platformId: SuspensionPlatformId;
  readonly gammaMode: AirGammaMode;
  readonly damperModel: DamperModel;
  readonly hboModel: HboModel | null;
  readonly airSpringModel: AirSpringModel | null;
  readonly coilSpringModel: CoilSpringModel | null;
  /** Zero-allocation evaluation writing directly into a reusable scratch struct. */
  evaluateInto(
    stroke_m: number,
    shaftVel_mps: number,
    normalLoad_N: number,
    out: MutableShaftForceBreakdown,
  ): void;
  /**
   * Upper bound of the shaft's damping slope dF/dv [N*s/m] over a window of strokes and speeds, for
   * choosing a stable substep (#158). Zero-allocation.
   */
  boundVelocitySlope(
    strokeLo_m: number,
    strokeHi_m: number,
    velLo_mps: number,
    velHi_mps: number,
    normalLoad_N: number,
  ): number;
  /** Static spring-only force [N] (with current port gammaMode or explicit override). */
  evaluateSpringOnly(stroke_m: number, gammaModeOverride?: AirGammaMode): number;
  /** Stored conservative elastic potential energy (spring + MCU end-stops) relative to s = 0 [J]. */
  evaluatePotentialEnergy(stroke_m: number, gammaModeOverride?: AirGammaMode): number;
  /** Hot-patch coefficients in-place for Live Dyno / Drop dial changes without allocating a new solver. */
  patchTuning(tuning: SuspensionTuningParams): void;
}

export function createMutableShaftForceBreakdown(): MutableShaftForceBreakdown {
  return {
    total_N: 0,
    spring_N: 0,
    endStop_N: 0,
    damper_N: 0,
    hbo_N: 0,
    friction_N: 0,
    endStopElastic_N: 0,
  };
}

const SAG_BISECTION_ITERATIONS = 60;

/**
 * Solve the static sag stroke [m] for a given static spring force law via 60-iteration bisection:
 *   F_spring(s_sag) + F_endstop(s_sag, 0) - MR(s_sag) * m_s * g_0 = 0
 */
export function solveSagStroke_m(
  tuning: SuspensionTuningParams,
  springForce_N: (stroke_m: number) => number,
): number {
  const model = SUSPENSION_MODELS[tuning.platformId];
  const kinematics = createKinematicsAdapterForPlatform(
    tuning.platformId,
    tuning.rigMode,
    tuning.wheelSetup,
  );
  const sprungWeight_N =
    computeSprungMass_kg(model.end, tuning.riderMass_kg, tuning.wheelSetup) * GRAVITY_MPS2;

  const residual = (s_m: number): number =>
    springForce_N(s_m) +
    evaluateEndStopForce(s_m, 0, model.endStops, model.maxStroke_m) -
    kinematics.solveFromStroke(s_m, 0, false).motionRatio * sprungWeight_N;

  let lo = -0.005;
  let hi = model.maxStroke_m * 1.05;
  // Spring outpushes the rider even at lo: clamp at top-out. Rider overpowers hi: clamp there.
  if (residual(lo) >= 0) return lo;
  if (residual(hi) <= 0) return hi;

  for (let i = 0; i < SAG_BISECTION_ITERATIONS; i++) {
    const mid = 0.5 * (lo + hi);
    if (residual(mid) < 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/** Air spring whose dynamic gas charge is anchored at this tuning's isothermal static sag (§0.5). */
function createSagAnchoredAirSpring(
  tuning: SuspensionTuningParams,
  model: SuspensionModelSpec,
): AirSpringModel | null {
  const { spring, maxStroke_m } = model;
  if (spring.type !== 'air') return null;
  const { airPsi, volumeTokens } = tuning;
  const unanchored = createAirSpringModel(spring, maxStroke_m, airPsi, volumeTokens);
  const sag_m = solveSagStroke_m(tuning, (s_m) => unanchored.evaluate(s_m, 'static'));
  return createAirSpringModel(spring, maxStroke_m, airPsi, volumeTokens, sag_m);
}

/**
 * Create a 1D SuspensionShaftPort from tuning parameters.
 * Decouples spring/damper/HBO/friction physics from both 2-DOF Quarter-Bike and future 4-DOF Half-Bike.
 */
export function createSuspensionShaftPort(
  tuning: SuspensionTuningParams,
  gammaMode: AirGammaMode = 'dynamic',
): ExtendedSuspensionShaftPort {
  let { model, damper } = getDamperSpec(tuning.platformId, tuning.damperVariantId);
  let airSpringModel = createSagAnchoredAirSpring(tuning, model);
  let coilSpringModel: CoilSpringModel | null =
    model.spring.type === 'coil'
      ? createCoilSpringModel(model.spring, tuning.coilRate_lbIn, tuning.coilPreloadTurns)
      : null;
  let damperModel = createDamperModel(damper, tuning);
  let hboModel: HboModel | null = damper.hbo
    ? createHboModel(damper.hbo, model.maxStroke_m, tuning.hboPosition)
    : null;
  let endStops = model.endStops;

  function evaluateSpringOnly(stroke_m: number, gammaModeOverride?: AirGammaMode): number {
    if (airSpringModel) {
      return airSpringModel.evaluate(stroke_m, gammaModeOverride ?? gammaMode);
    }
    if (coilSpringModel) {
      return coilSpringModel.evaluate(stroke_m);
    }
    return 0;
  }

  function evaluatePotentialEnergy(stroke_m: number, gammaModeOverride?: AirGammaMode): number {
    const springPe = airSpringModel
      ? airSpringModel.evaluatePotentialEnergy(stroke_m, gammaModeOverride ?? gammaMode)
      : coilSpringModel
        ? coilSpringModel.evaluatePotentialEnergy(stroke_m)
        : 0;
    return springPe + evaluateEndStopPotentialEnergy(stroke_m, endStops, model.maxStroke_m);
  }

  function evaluateInto(
    stroke_m: number,
    shaftVel_mps: number,
    normalLoad_N: number,
    out: MutableShaftForceBreakdown,
  ): void {
    const spring_N = airSpringModel
      ? airSpringModel.evaluate(stroke_m, gammaMode)
      : coilSpringModel
        ? coilSpringModel.evaluate(stroke_m)
        : 0;
    const endStop_N = evaluateEndStopForce(stroke_m, shaftVel_mps, endStops, model.maxStroke_m);
    const damper_N = damperModel.evaluate(shaftVel_mps);
    const hbo_N = hboModel ? hboModel.evaluate(stroke_m, shaftVel_mps) : 0;
    const friction_N = evaluateFrictionForce(shaftVel_mps, normalLoad_N, endStops);

    out.spring_N = spring_N;
    out.endStop_N = endStop_N;
    // Bumper damping only ever adds to the elastic force, so a zero total has a zero elastic part
    out.endStopElastic_N =
      endStop_N === 0 ? 0 : evaluateEndStopForce(stroke_m, 0, endStops, model.maxStroke_m);
    out.damper_N = damper_N;
    out.hbo_N = hbo_N;
    out.friction_N = friction_N;
    out.total_N = spring_N + endStop_N + damper_N + hbo_N + friction_N;
  }

  function boundVelocitySlope(
    strokeLo_m: number,
    strokeHi_m: number,
    velLo_mps: number,
    velHi_mps: number,
    normalLoad_N: number,
  ): number {
    const minSpeed_mps = velLo_mps > 0 ? velLo_mps : velHi_mps < 0 ? -velHi_mps : 0;
    return (
      damperModel.boundVelocitySlope(velLo_mps, velHi_mps) +
      boundFrictionSlope(minSpeed_mps, normalLoad_N, endStops) +
      boundEndStopVelocitySlope(strokeLo_m, strokeHi_m, endStops, model.maxStroke_m) +
      (hboModel ? hboModel.evaluateVelocitySlope(strokeHi_m, velHi_mps) : 0)
    );
  }

  function evaluateShaftForces(
    stroke_m: number,
    shaftVel_mps: number,
    normalLoad_N: number,
  ): ShaftForceBreakdown {
    const out = createMutableShaftForceBreakdown();
    evaluateInto(stroke_m, shaftVel_mps, normalLoad_N, out);
    return out;
  }

  function patchTuning(nextTuning: SuspensionTuningParams): void {
    const resolved = getDamperSpec(nextTuning.platformId, nextTuning.damperVariantId);
    model = resolved.model;
    damper = resolved.damper;
    endStops = model.endStops;
    airSpringModel = createSagAnchoredAirSpring(nextTuning, model);
    coilSpringModel =
      model.spring.type === 'coil'
        ? createCoilSpringModel(
            model.spring,
            nextTuning.coilRate_lbIn,
            nextTuning.coilPreloadTurns,
          )
        : null;
    damperModel = createDamperModel(damper, nextTuning);
    hboModel = damper.hbo
      ? createHboModel(damper.hbo, model.maxStroke_m, nextTuning.hboPosition)
      : null;
  }

  return {
    get id() {
      return model.id;
    },
    get platformId() {
      return model.id;
    },
    get maxStroke_m() {
      return model.maxStroke_m;
    },
    gammaMode,
    get damperModel() {
      return damperModel;
    },
    get hboModel() {
      return hboModel;
    },
    get airSpringModel() {
      return airSpringModel;
    },
    get coilSpringModel() {
      return coilSpringModel;
    },
    evaluateShaftForces,
    evaluateInto,
    boundVelocitySlope,
    evaluateSpringOnly,
    evaluatePotentialEnergy,
    patchTuning,
  };
}
