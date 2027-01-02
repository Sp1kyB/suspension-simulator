/**
 * Low-Frequency Zustand v5 Simulation Configuration Store (M3-02)
 * Stores ONLY user-driven UI settings, active mode, static sag, and summary KPI structs.
 * NEVER stores high-frequency playback time `t`, SoA TelemetrySlabs, or 60 fps physics state.
 *
 * Source of Truth: implementation_plan.md §0.1, §1.1, §3.2, §4
 */

import { create } from 'zustand';
import {
  GLOBAL_CHASSIS_SPEC,
  SUSPENSION_MODELS,
  TRAIL_SCENARIOS,
  getDefaultTuningForPlatform,
} from '../data/models';
import {
  recommendAirPsiForRider,
  recommendCoilRateForRider,
  recommendReboundClicksOut,
} from '../physics/constants/oemSpecs';
import { solveStaticSag } from '../physics/solvers/staticSagSolver';
import {
  type PinnedBaselineSnapshot,
  type TrailRunRecord,
  playbackController,
} from '../telemetry/playbackController';
import type {
  DamperVariantId,
  LiveDropConfig,
  LiveDynoConfig,
  MechanicalRigMode,
  PedallingConfig,
  RiderKpiSummary,
  RunKpiSummary,
  SimulationMode,
  StaticSagResult,
  SuspensionPlatformId,
  SuspensionTuningParams,
  TrailRunConfig,
  TrailScenarioId,
  ViewportMode,
  WheelSetupId,
} from '../types/contracts';
import { type RearShockId, usesFullBikeModel } from './bikeSetup';

export type WeightUnit = 'kg' | 'lb';

/** Conditions that must match for Baseline A deltas to be like-for-like. */
export interface ComparisonContext {
  readonly platformId: SuspensionPlatformId;
  readonly scenarioId: TrailScenarioId;
  readonly riderSpeed_mps: number;
  readonly rigMode: MechanicalRigMode;
  readonly pedallingTorque_Nm?: number;
  readonly pedallingCadence_rpm?: number;
}

export function buildComparisonContext(
  tuning: SuspensionTuningParams,
  trail: TrailRunConfig,
): ComparisonContext {
  const pedallingTorque_Nm = trail.pedalling?.meanCrankTorque_Nm ?? 0;
  const pedallingCadence_rpm = pedallingTorque_Nm > 0 ? (trail.pedalling?.cadence_rpm ?? 80) : 0;
  return {
    platformId: tuning.platformId,
    scenarioId: trail.scenarioId,
    riderSpeed_mps: trail.riderSpeed_mps,
    rigMode: tuning.rigMode,
    ...(pedallingTorque_Nm > 0 ? { pedallingTorque_Nm, pedallingCadence_rpm } : {}),
  };
}

export interface SimConfigState {
  readonly tuning: SuspensionTuningParams;
  readonly perPlatformTuning: Readonly<Record<SuspensionPlatformId, SuspensionTuningParams>>;
  /** The rear shock on the bike: the last one selected. It stays fitted while the fork is selected. */
  readonly fittedShockId: RearShockId;
  readonly simulationMode: SimulationMode;
  readonly viewportMode: ViewportMode;
  /** Experimental CAD fork and shocks in the 3D view. Appearance only; never part of a tuning. */
  readonly realisticModels: boolean;
  /** Experimental Capra bike in the full-bike view. Appearance only; never part of a tuning. */
  readonly capraModel: boolean;
  /** Experimental Horst-link bike in the full-bike view. Appearance only; never part of a tuning. */
  readonly horstModel: boolean;
  /** Textured dirt under the bike instead of the grid floor. Appearance only; never part of a tuning. */
  readonly realisticGround: boolean;
  readonly savedNonDynoRigMode: MechanicalRigMode;
  readonly weightUnit: WeightUnit;
  readonly trail: TrailRunConfig;
  readonly liveDrop: LiveDropConfig;
  readonly liveDyno: LiveDynoConfig;
  readonly liveDynoRunning: boolean;

  readonly staticSag: StaticSagResult;
  readonly kpis: RunKpiSummary | null;
  /** Rider g of the same run; null when the single-end model produced it. */
  readonly riderKpis: RiderKpiSummary | null;
  readonly computeTime_ms: number;
  /** Context of the run that produced `kpis`; it lags the dials while a solve is pending. */
  readonly kpisContext: ComparisonContext | null;

  readonly pinnedBaselineContext: ComparisonContext | null;
  readonly pinnedBaselineKpis: RunKpiSummary | null;
  readonly pinnedBaselineRiderKpis: RiderKpiSummary | null;
  readonly pinnedBaselineLabel: string | null;
  readonly pinnedBaselinePlatformId: SuspensionPlatformId | null;
  readonly pinnedBaselineWheelSetup: WheelSetupId | null;

  readonly isComputing: boolean;
  readonly workerError: string | null;

  // Actions
  setPlatform: (platformId: SuspensionPlatformId) => void;
  setDamperVariant: (variantId: DamperVariantId) => void;
  setWheelSetup: (wheelSetup: WheelSetupId) => void;
  setRiderMass: (riderMass_kg: number) => void;
  applyRecommendedSetup: () => void;
  updateTuning: (patch: Partial<SuspensionTuningParams>) => void;
  setSimulationMode: (mode: SimulationMode) => void;
  setViewportMode: (mode: ViewportMode) => void;
  setRealisticModels: (enabled: boolean) => void;
  setCapraModel: (enabled: boolean) => void;
  setHorstModel: (enabled: boolean) => void;
  setRealisticGround: (enabled: boolean) => void;
  setRigMode: (rigMode: MechanicalRigMode) => void;
  setWeightUnit: (unit: WeightUnit) => void;
  setTrailScenario: (scenarioId: TrailScenarioId) => void;
  setRiderSpeed: (riderSpeed_mps: number) => void;
  setTrailPedalling: (patch: Partial<PedallingConfig> | null) => void;
  setLiveDropHeight: (dropHeight_m: number) => void;
  setLiveDynoConfig: (patch: Partial<LiveDynoConfig>) => void;
  setLiveDynoRunning: (running: boolean) => void;
  setRunResult: (result: {
    readonly staticSag: StaticSagResult;
    readonly kpis: RunKpiSummary;
    readonly riderKpis?: RiderKpiSummary;
    readonly computeTime_ms: number;
    readonly context?: ComparisonContext;
  }) => void;
  setStaticSag: (staticSag: StaticSagResult) => void;
  setIsComputing: (isComputing: boolean) => void;
  setWorkerError: (message: string | null) => void;
  pinBaseline: (customLabel?: string) => void;
  clearBaseline: () => void;
  resetPlatformDefaults: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function buildBaselineLabel(tuning: SuspensionTuningParams): string {
  const wheelLabel =
    tuning.wheelSetup === 'mullet' ? 'Mullet' : tuning.wheelSetup === '27.5' ? '27.5"' : '29er';
  if (tuning.platformId === 'fox38') {
    const damperLabel = tuning.damperVariantId === 'grip2' ? 'GRIP2' : 'GRIP X2';
    return `Fox 38 ${damperLabel} · ${wheelLabel} · ${Math.round(tuning.airPsi)} PSI · ${tuning.volumeTokens} tok`;
  }
  if (tuning.platformId === 'floatX2') {
    return `Float X2 · ${wheelLabel} · ${Math.round(tuning.airPsi)} PSI · ${tuning.volumeTokens} tok`;
  }
  return `Super Deluxe · ${wheelLabel} · ${tuning.coilRate_lbIn} lb/in · HBO ${tuning.hboPosition}`;
}

/** Baseline A fields for the end the pinned run shows. */
function describePin(pinned: PinnedBaselineSnapshot) {
  return {
    pinnedBaselineContext: buildComparisonContext(pinned.tuning, pinned.trail),
    pinnedBaselineKpis: pinned.kpis,
    pinnedBaselineRiderKpis: pinned.riderKpis ?? null,
    pinnedBaselineLabel: pinned.label,
    pinnedBaselinePlatformId: pinned.tuning.platformId,
    pinnedBaselineWheelSetup: pinned.tuning.wheelSetup,
  };
}

function describeBikeRun(run: TrailRunRecord) {
  return { kpis: run.kpis, kpisContext: buildComparisonContext(run.tuning, run.trail) };
}

const initialFox38 = getDefaultTuningForPlatform('fox38');
const initialFloatX2 = getDefaultTuningForPlatform('floatX2');
const initialSuperDeluxe = getDefaultTuningForPlatform('superDeluxeCoil');

const initialPerPlatform: Record<SuspensionPlatformId, SuspensionTuningParams> = {
  fox38: initialFox38,
  floatX2: initialFloatX2,
  superDeluxeCoil: initialSuperDeluxe,
};

const initialStaticSag = solveStaticSag(initialFox38);

export const useSimConfigStore = create<SimConfigState>((set, get) => ({
  tuning: initialFox38,
  perPlatformTuning: initialPerPlatform,
  fittedShockId: 'floatX2',
  simulationMode: 'trailRun',
  viewportMode: 'fullBike',
  realisticModels: false,
  capraModel: false,
  horstModel: false,
  realisticGround: false,
  savedNonDynoRigMode: 'inFrame',
  weightUnit: 'kg',
  trail: {
    scenarioId: 'mixedEnduro',
    riderSpeed_mps: TRAIL_SCENARIOS.mixedEnduro.defaultSpeed_mps,
  },
  liveDrop: {
    dropHeight_m: 1.2,
  },
  liveDyno: {
    frequency_Hz: 3.5,
    amplitude_m: 0.015,
    midStrokeBiasFraction: 0.4,
  },
  liveDynoRunning: true,

  staticSag: initialStaticSag,
  kpis: null,
  riderKpis: null,
  computeTime_ms: 0,
  kpisContext: null,

  pinnedBaselineContext: null,
  pinnedBaselineKpis: null,
  pinnedBaselineRiderKpis: null,
  pinnedBaselineLabel: null,
  pinnedBaselinePlatformId: null,
  pinnedBaselineWheelSetup: null,

  isComputing: false,
  workerError: null,

  setPlatform: (platformId) => {
    const state = get();
    if (state.tuning.platformId === platformId) {
      return;
    }
    const stored = state.perPlatformTuning[platformId];
    const targetRigMode: MechanicalRigMode =
      state.simulationMode === 'liveDyno' ? 'directBench' : state.savedNonDynoRigMode;
    const nextTuning: SuspensionTuningParams = {
      ...stored,
      riderMass_kg: state.tuning.riderMass_kg,
      wheelSetup: state.tuning.wheelSetup,
      rigMode: targetRigMode,
    };

    const [minAmp, maxAmp] = SUSPENSION_MODELS[platformId].dynoAmplitudeRange_m;
    const clampedAmp = clamp(state.liveDyno.amplitude_m, minAmp, maxAmp);

    // On the full bike both ends are already solved: show the other one's results
    playbackController.selectPlatform(platformId);
    const run = playbackController.getLastTrailRun();
    const pinned = playbackController.getPinnedBaseline();
    const fittedShockId = platformId === 'fox38' ? state.fittedShockId : platformId;
    // Then nothing is solved again, so an earlier failure still stands
    const isSelectionOnly =
      usesFullBikeModel(state.simulationMode, nextTuning) &&
      usesFullBikeModel(state.simulationMode, state.tuning) &&
      fittedShockId === state.fittedShockId;

    set({
      ...(run?.riderKpis ? describeBikeRun(run) : {}),
      ...(pinned ? describePin(pinned) : {}),
      fittedShockId,
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [state.tuning.platformId]: state.tuning,
        [platformId]: nextTuning,
      },
      liveDyno:
        clampedAmp === state.liveDyno.amplitude_m
          ? state.liveDyno
          : { ...state.liveDyno, amplitude_m: clampedAmp },
      staticSag: solveStaticSag(nextTuning),
      workerError: isSelectionOnly ? state.workerError : null,
    });
  },

  setDamperVariant: (variantId) => {
    const state = get();
    const model = SUSPENSION_MODELS[state.tuning.platformId];
    const nextDamper = model.dampers[variantId];
    if (!nextDamper || state.tuning.damperVariantId === variantId) {
      return;
    }

    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      damperVariantId: variantId,
      lscClicksOut: clamp(state.tuning.lscClicksOut, 0, nextDamper.lsc.maxClicksOut),
      hscClicksOut: clamp(state.tuning.hscClicksOut, 0, nextDamper.hsc.maxClicksOut),
      lsrClicksOut: clamp(state.tuning.lsrClicksOut, 0, nextDamper.lsr.maxClicksOut),
      hsrClicksOut: nextDamper.hsr
        ? clamp(state.tuning.hsrClicksOut, 0, nextDamper.hsr.maxClicksOut)
        : 0,
      hboPosition: nextDamper.hbo ? state.tuning.hboPosition : 3,
    };

    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
      workerError: null,
    });
  },

  setWheelSetup: (wheelSetup) => {
    const state = get();
    if (state.tuning.wheelSetup === wheelSetup) {
      return;
    }
    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      wheelSetup,
    };
    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
      workerError: null,
    });
  },

  setRiderMass: (riderMass_kg) => {
    const state = get();
    const clamped = clamp(
      riderMass_kg,
      GLOBAL_CHASSIS_SPEC.riderMassMin_kg,
      GLOBAL_CHASSIS_SPEC.riderMassMax_kg,
    );
    if (clamped === state.tuning.riderMass_kg) {
      return;
    }
    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      riderMass_kg: clamped,
    };
    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
    });
  },

  applyRecommendedSetup: () => {
    const state = get();
    const { platformId, damperVariantId, riderMass_kg, wheelSetup } = state.tuning;
    const lsrClicksOut = recommendReboundClicksOut(platformId, damperVariantId, riderMass_kg);

    const nextTuning: SuspensionTuningParams =
      platformId === 'superDeluxeCoil'
        ? {
            ...state.tuning,
            coilRate_lbIn: recommendCoilRateForRider(riderMass_kg, wheelSetup),
            coilPreloadTurns: 2.0,
            lsrClicksOut,
          }
        : {
            ...state.tuning,
            airPsi: recommendAirPsiForRider(platformId, riderMass_kg, wheelSetup),
            lsrClicksOut,
          };

    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
    });
  },

  updateTuning: (patch) => {
    const state = get();
    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      ...patch,
    };
    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
    });
  },

  setSimulationMode: (mode) => {
    const state = get();
    if (state.simulationMode === mode) {
      return;
    }
    // ADR-02: entering Trail Run, or leaving Live Dyno into Full Bike, always restores In-Frame.
    const forceInFrame =
      mode === 'trailRun' || (mode !== 'liveDyno' && state.viewportMode === 'fullBike');
    const savedNonDynoRigMode: MechanicalRigMode = forceInFrame
      ? 'inFrame'
      : state.savedNonDynoRigMode;
    const nextRigMode: MechanicalRigMode =
      mode === 'liveDyno' ? 'directBench' : savedNonDynoRigMode;
    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      rigMode: nextRigMode,
    };

    playbackController.setMode(mode);

    set({
      simulationMode: mode,
      savedNonDynoRigMode,
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
      workerError: null,
    });
  },

  setViewportMode: (mode) => {
    const state = get();
    if (state.viewportMode === mode) {
      return;
    }
    // ADR-02: Switching to Full Bike outside Live Dyno enforces In-Frame Kinematics.
    if (mode === 'fullBike' && state.simulationMode !== 'liveDyno' && state.tuning.rigMode !== 'inFrame') {
      const nextTuning: SuspensionTuningParams = {
        ...state.tuning,
        rigMode: 'inFrame',
      };
      set({
        viewportMode: mode,
        savedNonDynoRigMode: 'inFrame',
        tuning: nextTuning,
        perPlatformTuning: {
          ...state.perPlatformTuning,
          [nextTuning.platformId]: nextTuning,
        },
        staticSag: solveStaticSag(nextTuning),
      });
      return;
    }
    set({ viewportMode: mode });
  },

  setRealisticModels: (enabled) => set({ realisticModels: enabled }),
  // One bike at a time
  setCapraModel: (enabled) =>
    set(enabled ? { capraModel: true, horstModel: false } : { capraModel: false }),
  setRealisticGround: (enabled) => set({ realisticGround: enabled }),
  setHorstModel: (enabled) =>
    set(enabled ? { horstModel: true, capraModel: false } : { horstModel: false }),

  setRigMode: (rigMode) => {
    const state = get();
    // ADR-02: Live Dyno owns the rig; Full Bike is always In-Frame.
    if (
      state.simulationMode === 'liveDyno' ||
      (state.viewportMode === 'fullBike' && rigMode !== 'inFrame')
    ) {
      return;
    }
    const nextTuning: SuspensionTuningParams = {
      ...state.tuning,
      rigMode,
    };
    set({
      savedNonDynoRigMode: rigMode,
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
    });
  },

  setWeightUnit: (weightUnit) => set({ weightUnit }),

  setTrailScenario: (scenarioId) => {
    const state = get();
    if (state.trail.scenarioId === scenarioId) {
      return;
    }
    const meta = TRAIL_SCENARIOS[scenarioId];
    set({
      trail: {
        ...state.trail,
        scenarioId,
        riderSpeed_mps: clamp(state.trail.riderSpeed_mps, meta.minSpeed_mps, meta.maxSpeed_mps),
      },
    });
  },

  setRiderSpeed: (riderSpeed_mps) => {
    const state = get();
    const meta = TRAIL_SCENARIOS[state.trail.scenarioId];
    const clamped = clamp(riderSpeed_mps, meta.minSpeed_mps, meta.maxSpeed_mps);
    if (clamped === state.trail.riderSpeed_mps) {
      return;
    }
    set({
      trail: {
        ...state.trail,
        riderSpeed_mps: clamped,
      },
    });
  },

  setTrailPedalling: (patch) => {
    const state = get();
    if (patch === null) {
      if (!state.trail.pedalling) {
        return;
      }
      const { pedalling: _omitted, ...rest } = state.trail;
      void _omitted;
      set({ trail: rest });
      return;
    }
    const current = state.trail.pedalling;
    const nextTorque = clamp(
      patch.meanCrankTorque_Nm ?? current?.meanCrankTorque_Nm ?? 0,
      0,
      160,
    );
    const nextCadence = clamp(patch.cadence_rpm ?? current?.cadence_rpm ?? 80, 40, 120);
    if (nextTorque <= 0) {
      if (!current) {
        return;
      }
      const { pedalling: _omitted, ...rest } = state.trail;
      void _omitted;
      set({ trail: rest });
      return;
    }
    if (
      current &&
      current.meanCrankTorque_Nm === nextTorque &&
      current.cadence_rpm === nextCadence
    ) {
      return;
    }
    set({
      trail: {
        ...state.trail,
        pedalling: {
          meanCrankTorque_Nm: nextTorque,
          cadence_rpm: nextCadence,
        },
      },
    });
  },

  setLiveDropHeight: (dropHeight_m) => {
    const clamped = clamp(dropHeight_m, 0.5, 2.0);
    set({ liveDrop: { dropHeight_m: clamped } });
  },

  setLiveDynoConfig: (patch) => {
    const state = get();
    const [minAmp, maxAmp] = SUSPENSION_MODELS[state.tuning.platformId].dynoAmplitudeRange_m;
    const nextFreq = clamp(patch.frequency_Hz ?? state.liveDyno.frequency_Hz, 0.5, 15.0);
    const nextAmp = clamp(patch.amplitude_m ?? state.liveDyno.amplitude_m, minAmp, maxAmp);
    const nextBias = clamp(
      patch.midStrokeBiasFraction ?? state.liveDyno.midStrokeBiasFraction,
      0.15,
      0.75,
    );
    set({
      liveDyno: {
        frequency_Hz: nextFreq,
        amplitude_m: nextAmp,
        midStrokeBiasFraction: nextBias,
      },
    });
  },

  setLiveDynoRunning: (liveDynoRunning) => set({ liveDynoRunning }),

  setRunResult: ({ staticSag, kpis, riderKpis, computeTime_ms, context }) =>
    set({
      kpisContext: context ?? null,
      staticSag,
      kpis,
      riderKpis: riderKpis ?? null,
      computeTime_ms,
      isComputing: false,
      workerError: null,
    }),

  setStaticSag: (staticSag) => set({ staticSag }),
  setIsComputing: (isComputing) => set({ isComputing }),
  setWorkerError: (workerError) => set({ workerError, isComputing: false }),

  pinBaseline: (customLabel) => {
    if (get().simulationMode !== 'trailRun') {
      return;
    }
    const pinned = playbackController.pinLastTrailRun(
      (tuning) => customLabel ?? buildBaselineLabel(tuning),
    );
    if (!pinned) {
      return;
    }
    set(describePin(pinned));
  },

  clearBaseline: () => {
    playbackController.clearBaseline();
    set({
      pinnedBaselineContext: null,
      pinnedBaselineKpis: null,
      pinnedBaselineRiderKpis: null,
      pinnedBaselineLabel: null,
      pinnedBaselinePlatformId: null,
      pinnedBaselineWheelSetup: null,
    });
  },

  resetPlatformDefaults: () => {
    const state = get();
    const defaults = getDefaultTuningForPlatform(
      state.tuning.platformId,
      state.tuning.riderMass_kg,
      state.tuning.damperVariantId,
    );
    const nextTuning: SuspensionTuningParams = {
      ...defaults,
      wheelSetup: state.tuning.wheelSetup,
      rigMode: state.tuning.rigMode,
    };
    set({
      tuning: nextTuning,
      perPlatformTuning: {
        ...state.perPlatformTuning,
        [nextTuning.platformId]: nextTuning,
      },
      staticSag: solveStaticSag(nextTuning),
    });
  },
}));

/** The CAD fork and shocks show with "Realistic models", and always on the full Horst bike. */
export const selectCadModels = (s: SimConfigState): boolean =>
  s.realisticModels || (s.horstModel && s.viewportMode === 'fullBike');

/** Studio reflections, which the metals of every CAD model need. */
export const selectStudioLook = (s: SimConfigState): boolean =>
  selectCadModels(s) || (s.capraModel && s.viewportMode === 'fullBike');
