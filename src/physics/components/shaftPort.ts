/**
 * Unified 1D Suspension Shaft Port (2-DOF -> 4-DOF Reusable Component Boundary) (M2-04)
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 * Source of Truth: implementation_plan.md §2.5, §2.6, §3.3
 */

import type {
  ShaftForceBreakdown,
  SuspensionPlatformId,
  SuspensionShaftPort,
  SuspensionTuningParams,
} from '../../types/contracts';
import { getDamperSpec } from '../constants/oemSpecs';
import { type AirGammaMode, type AirSpringModel, createAirSpringModel } from './airSpring';
import {
  type CoilSpringModel,
  type HboModel,
  createCoilSpringModel,
  createHboModel,
} from './coilSpring';
import { type DamperModel, createDamperModel } from './damper';
import {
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
  };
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
  let airSpringModel: AirSpringModel | null =
    model.spring.type === 'air'
      ? createAirSpringModel(model.spring, model.maxStroke_m, tuning.airPsi, tuning.volumeTokens)
      : null;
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
    out.damper_N = damper_N;
    out.hbo_N = hbo_N;
    out.friction_N = friction_N;
    out.total_N = spring_N + endStop_N + damper_N + hbo_N + friction_N;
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
    airSpringModel =
      model.spring.type === 'air'
        ? createAirSpringModel(
            model.spring,
            model.maxStroke_m,
            nextTuning.airPsi,
            nextTuning.volumeTokens,
          )
        : null;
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
    evaluateSpringOnly,
    evaluatePotentialEnergy,
    patchTuning,
  };
}
