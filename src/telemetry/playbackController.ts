/**
 * Non-React Imperative PlaybackController Singleton (M3-02)
 * Owns active/pinned SoA TelemetrySlabs, StaticCurveData, playhead clock, and
 * 60 fps zero-allocation subscriber notifications OUTSIDE React / Zustand state.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2, §3.3
 */

import { SUSPENSION_MODELS, getDefaultTuningForPlatform } from '../data/models';
import { computeRiderFrameLever_m } from '../physics/components/riderBody';
import {
  type MutableHorstLinkPivots,
  createHorstLinkLutSample,
  createHorstLinkPivots,
  getHorstLinkLut,
} from '../physics/kinematics/horstLinkSolver';
import { solveStaticSag } from '../physics/solvers/staticSagSolver';
import type {
  BikePoseSnapshot,
  BikeSetupTuning,
  ChassisSampleCursor,
  ChassisSlab,
  EndRunResult,
  LiveTelemetryPacket,
  RiderKpiSummary,
  RunKpiSummary,
  SimulationMode,
  StaticCurveData,
  StaticSagResult,
  SuspensionEnd,
  SuspensionPlatformId,
  SuspensionTuningParams,
  TelemetrySampleCursor,
  TelemetrySlab,
  TrailRunConfig,
  WheelSetupId,
} from '../types/contracts';

export type DataChangeReason = 'trailRun' | 'curves' | 'baseline' | 'liveTrace';

export interface TransportSnapshot {
  readonly isPlaying: boolean;
  readonly playbackRate: number;
  readonly loop: boolean;
  readonly duration_s: number;
  readonly mode: SimulationMode;
}

/** One end of a completed Trail Run solve: trace, curves, KPIs and the inputs that produced them. */
export interface TrailRunRecord {
  readonly slab: TelemetrySlab;
  readonly curves: StaticCurveData;
  readonly staticSag: StaticSagResult;
  readonly tuning: SuspensionTuningParams;
  readonly trail: TrailRunConfig;
  readonly kpis: RunKpiSummary;
  /** Set only by the full-bike model. */
  readonly riderKpis?: RiderKpiSummary;
}

/** One completed full-bike Trail Run solve. */
export interface BikeRunRecord {
  readonly ends: Readonly<Record<SuspensionEnd, EndRunResult>>;
  readonly chassis: ChassisSlab;
  readonly riderKpis: RiderKpiSummary;
  readonly setup: BikeSetupTuning;
  readonly trail: TrailRunConfig;
}

/** Terrain and wheels of the full-bike run on screen: all the terrain floor needs. */
export interface ActiveTrailContext {
  readonly trail: TrailRunConfig;
  readonly wheelSetup: WheelSetupId;
}

export interface PinnedBaselineSnapshot extends TrailRunRecord {
  readonly label: string;
}

/**
 * Furthest travel reached in the current run, per end: where each sag O-ring has been pushed to.
 * A new run is a new Trail Run solve, a mode change, a new live session or a Drop Now. Within one
 * run the marks only grow, through looping and scrubbing.
 */
export interface TravelMarks {
  readonly front_m: number;
  readonly rear_m: number;
  /** The displayed end, for the isolated rig. */
  readonly current_m: number;
}

export interface WheelAngles {
  readonly front_rad: number;
  readonly rear_rad: number;
}

export interface PlaybackFrameView {
  readonly mode: SimulationMode;
  readonly playheadTime_s: number;
  readonly duration_s: number;
  readonly current: Readonly<TelemetrySampleCursor>;
  readonly ghost: Readonly<TelemetrySampleCursor> | null;
  readonly bikePose: Readonly<BikePoseSnapshot>;
  readonly liveTraceCount: number;
  readonly travelMarks: TravelMarks;
  readonly wheelAngles: WheelAngles;
}

export type FrameListener = (frame: PlaybackFrameView) => void;
export type DataListener = (reason: DataChangeReason) => void;
export type TransportListener = (transport: TransportSnapshot) => void;

/** The run's ends: both for the full bike, one for the single-end model. */
type RunEnds<T> = Partial<Record<SuspensionEnd, T>>;

interface CompletedRun {
  readonly ends: RunEnds<TrailRunRecord>;
  /** Null for a single-end run. */
  readonly bike: { readonly chassis: ChassisSlab; readonly context: ActiveTrailContext } | null;
}

/** What one end of the full bike is showing. Mutated in place by live ticks. */
interface BikeEndChannel {
  slab: TelemetrySlab;
  curves: StaticCurveData;
  staticSag: StaticSagResult;
  tuning: SuspensionTuningParams;
}

const ENDS = ['front', 'rear'] as const;
const MAX_FRAME_DT_S = 0.05;

function createEmptyCursor(): TelemetrySampleCursor {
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

function copyCursor(src: Readonly<TelemetrySampleCursor>, dst: TelemetrySampleCursor): void {
  dst.time_s = src.time_s;
  dst.stroke_m = src.stroke_m;
  dst.strokePct = src.strokePct;
  dst.shaftVel_mps = src.shaftVel_mps;
  dst.wheelTravel_m = src.wheelTravel_m;
  dst.terrainZ_m = src.terrainZ_m;
  dst.sprungZ_m = src.sprungZ_m;
  dst.unsprungZ_m = src.unsprungZ_m;
  dst.sprungAccG = src.sprungAccG;
  dst.springForce_N = src.springForce_N;
  dst.dampingForce_N = src.dampingForce_N;
  dst.hboForce_N = src.hboForce_N;
  dst.tyreForce_N = src.tyreForce_N;
  dst.rockerAngle_rad = src.rockerAngle_rad;
  dst.wheelOmega_radps = src.wheelOmega_radps;
  dst.tyreSlipRatio = src.tyreSlipRatio;
  dst.bottomOutActive = src.bottomOutActive;
  dst.airborne = src.airborne;
}

/** Deep-clone an SoA TelemetrySlab so pinned A/B ghost baselines never alias active buffers. */
function cloneSlab(src: TelemetrySlab): TelemetrySlab {
  const buffer = src.buffer.slice(0);
  const bytesPerChannel = src.sampleCount * Float32Array.BYTES_PER_ELEMENT;
  const view = (idx: number) => new Float32Array(buffer, idx * bytesPerChannel, src.sampleCount);

  return {
    buffer,
    sampleCount: src.sampleCount,
    sampleRate_Hz: src.sampleRate_Hz,
    duration_s: src.duration_s,
    time_s: view(0),
    stroke_m: view(1),
    strokePct: view(2),
    shaftVel_mps: view(3),
    wheelTravel_m: view(4),
    terrainZ_m: view(5),
    sprungZ_m: view(6),
    unsprungZ_m: view(7),
    sprungAccG: view(8),
    springForce_N: view(9),
    dampingForce_N: view(10),
    hboForce_N: view(11),
    tyreForce_N: view(12),
    rockerAngle_rad: view(13),
    wheelOmega_radps: view(14),
    tyreSlipRatio: view(15),
  };
}

function cloneCurves(src: StaticCurveData): StaticCurveData {
  return {
    stroke_mm: new Float32Array(src.stroke_mm),
    staticSpringForce_N: new Float32Array(src.staticSpringForce_N),
    dynamicSpringForce_N: new Float32Array(src.dynamicSpringForce_N),
    velocity_mps: new Float32Array(src.velocity_mps),
    damperForce_N: new Float32Array(src.damperForce_N),
    hboForceAt90Pct_N: new Float32Array(src.hboForceAt90Pct_N),
  };
}

function computeCurvesFingerprint(curves: StaticCurveData): number {
  const n = curves.stroke_mm.length;
  if (n === 0) {
    return 0;
  }
  const mid = n >> 1;
  const last = n - 1;
  return (
    curves.staticSpringForce_N[0]! * 1 +
    curves.staticSpringForce_N[mid]! * 1.13 +
    curves.dynamicSpringForce_N[last]! * 1.27 +
    curves.damperForce_N[0]! * 1.41 +
    curves.damperForce_N[mid]! * 1.57 +
    curves.damperForce_N[last]! * 1.73 +
    curves.hboForceAt90Pct_N[last]! * 1.91
  );
}

/** The unselected end of the bike. The single-end model draws it held at sag. */
export function passivePlatformFor(
  platformId: SuspensionPlatformId,
  fittedShockId: SuspensionPlatformId = 'floatX2',
): SuspensionPlatformId {
  return platformId === 'fox38' ? fittedShockId : 'fox38';
}

/**
 * Compute passive end static sag [m] for the single-end model so the unselected suspension end
 * sits at the static sag of the user's stored setup for it (ISS-047).
 */
function computePassiveEndSag_m(
  tuning: SuspensionTuningParams,
  passiveId: SuspensionPlatformId,
  stored: SuspensionTuningParams | undefined,
): number {
  const base = stored ?? getDefaultTuningForPlatform(passiveId, tuning.riderMass_kg);
  return solveStaticSag({
    ...base,
    riderMass_kg: tuning.riderMass_kg,
    wheelSetup: tuning.wheelSetup,
    rigMode: 'inFrame',
  }).staticSag_m;
}

/**
 * O(1) index lookup + linear interpolation across all 16 SoA Float32 channels.
 */
function sampleSlabAtTime(
  slab: TelemetrySlab,
  time_s: number,
  out: TelemetrySampleCursor,
  validCount: number = slab.sampleCount,
): void {
  const count = Math.min(validCount, slab.sampleCount);
  if (count <= 0) {
    return;
  }
  if (count === 1) {
    out.time_s = slab.time_s[0] ?? 0;
    out.stroke_m = slab.stroke_m[0] ?? 0;
    out.strokePct = slab.strokePct[0] ?? 0;
    out.shaftVel_mps = slab.shaftVel_mps[0] ?? 0;
    out.wheelTravel_m = slab.wheelTravel_m[0] ?? 0;
    out.terrainZ_m = slab.terrainZ_m[0] ?? 0;
    out.sprungZ_m = slab.sprungZ_m[0] ?? 0;
    out.unsprungZ_m = slab.unsprungZ_m[0] ?? 0;
    out.sprungAccG = slab.sprungAccG[0] ?? 0;
    out.springForce_N = slab.springForce_N[0] ?? 0;
    out.dampingForce_N = slab.dampingForce_N[0] ?? 0;
    out.hboForce_N = slab.hboForce_N[0] ?? 0;
    out.tyreForce_N = slab.tyreForce_N[0] ?? 0;
    out.rockerAngle_rad = slab.rockerAngle_rad[0] ?? 0;
    out.wheelOmega_radps = slab.wheelOmega_radps[0] ?? 0;
    out.tyreSlipRatio = slab.tyreSlipRatio[0] ?? 0;
    out.bottomOutActive = out.strokePct >= 98.0;
    out.airborne = out.tyreForce_N <= 1e-3;
    return;
  }

  const t0 = slab.time_s[0] ?? 0;
  const maxIdx = count - 1;
  const tEnd = slab.time_s[maxIdx] ?? slab.duration_s;
  const clampedT = time_s <= t0 ? t0 : time_s >= tEnd ? tEnd : time_s;

  const fIdx = (clampedT - t0) * slab.sampleRate_Hz;
  const i0 = Math.max(0, Math.min(maxIdx - 1, Math.floor(fIdx)));
  const i1 = i0 + 1;
  const alpha = Math.max(0, Math.min(1, fIdx - i0));
  const inv = 1 - alpha;

  out.time_s = clampedT;
  out.stroke_m = slab.stroke_m[i0]! * inv + slab.stroke_m[i1]! * alpha;
  out.strokePct = slab.strokePct[i0]! * inv + slab.strokePct[i1]! * alpha;
  out.shaftVel_mps = slab.shaftVel_mps[i0]! * inv + slab.shaftVel_mps[i1]! * alpha;
  out.wheelTravel_m = slab.wheelTravel_m[i0]! * inv + slab.wheelTravel_m[i1]! * alpha;
  out.terrainZ_m = slab.terrainZ_m[i0]! * inv + slab.terrainZ_m[i1]! * alpha;
  out.sprungZ_m = slab.sprungZ_m[i0]! * inv + slab.sprungZ_m[i1]! * alpha;
  out.unsprungZ_m = slab.unsprungZ_m[i0]! * inv + slab.unsprungZ_m[i1]! * alpha;
  out.sprungAccG = slab.sprungAccG[i0]! * inv + slab.sprungAccG[i1]! * alpha;
  out.springForce_N = slab.springForce_N[i0]! * inv + slab.springForce_N[i1]! * alpha;
  out.dampingForce_N = slab.dampingForce_N[i0]! * inv + slab.dampingForce_N[i1]! * alpha;
  out.hboForce_N = slab.hboForce_N[i0]! * inv + slab.hboForce_N[i1]! * alpha;
  out.tyreForce_N = slab.tyreForce_N[i0]! * inv + slab.tyreForce_N[i1]! * alpha;
  out.rockerAngle_rad = slab.rockerAngle_rad[i0]! * inv + slab.rockerAngle_rad[i1]! * alpha;
  out.wheelOmega_radps = slab.wheelOmega_radps[i0]! * inv + slab.wheelOmega_radps[i1]! * alpha;
  out.tyreSlipRatio = slab.tyreSlipRatio[i0]! * inv + slab.tyreSlipRatio[i1]! * alpha;
  out.bottomOutActive = out.strokePct >= 98.0;
  out.airborne = out.tyreForce_N <= 1e-3;
}

/** Linear interpolation of the chassis channels at `time_s`. */
function sampleChassisAtTime(slab: ChassisSlab, time_s: number, out: ChassisSampleCursor): void {
  const maxIdx = slab.sampleCount - 1;
  if (maxIdx < 0) {
    return;
  }
  const fIdx = Math.max(0, Math.min(maxIdx, (time_s - slab.time_s[0]!) * slab.sampleRate_Hz));
  const i0 = Math.min(Math.max(0, maxIdx - 1), Math.floor(fIdx));
  const i1 = Math.min(maxIdx, i0 + 1);
  const alpha = fIdx - i0;
  const inv = 1 - alpha;
  out.time_s = slab.time_s[i0]! * inv + slab.time_s[i1]! * alpha;
  out.frameHeave_m = slab.frameHeave_m[i0]! * inv + slab.frameHeave_m[i1]! * alpha;
  out.framePitch_rad = slab.framePitch_rad[i0]! * inv + slab.framePitch_rad[i1]! * alpha;
  out.riderHeave_m = slab.riderHeave_m[i0]! * inv + slab.riderHeave_m[i1]! * alpha;
  out.riderPitch_rad = slab.riderPitch_rad[i0]! * inv + slab.riderPitch_rad[i1]! * alpha;
  out.frameAccG = slab.frameAccG[i0]! * inv + slab.frameAccG[i1]! * alpha;
  out.riderAccG = slab.riderAccG[i0]! * inv + slab.riderAccG[i1]! * alpha;
}

export class PlaybackController {
  private mode: SimulationMode = 'trailRun';
  private isPlaying = true;
  private playbackRate = 1.0;
  private loop = true;
  private playheadTime_s = 0;

  private selectedPlatformId: SuspensionPlatformId = 'fox38';
  private selectedEnd: SuspensionEnd = 'front';
  /** Both ends of the full bike; null while the single-end model is on screen. */
  private bikeEnds: Record<SuspensionEnd, BikeEndChannel> | null = null;
  /** Trace behind the chassis cursor; null in a live drop, which streams only the latest sample. */
  private activeChassis: ChassisSlab | null = null;
  private activeTrailContext: ActiveTrailContext | null = null;
  private riderLever_m = 0;
  private riderLeverKey = '';

  // The displayed end: every chart, card and HUD reads these
  private activeSlab: TelemetrySlab | null = null;
  private activeCurves: StaticCurveData | null = null;
  private activeCurvesRef: StaticCurveData | null = null;
  private activeCurvesFingerprint = Number.NaN;
  private activeStaticSag: StaticSagResult | null = null;
  private activeTuning: SuspensionTuningParams | null = null;
  private passiveEndSag_m = 0.0195;
  private lastPassiveKey = '';
  private lastPassiveSetup: SuspensionTuningParams | undefined;
  private platformSetups: Readonly<
    Partial<Record<SuspensionPlatformId, SuspensionTuningParams>>
  > = {};
  private fittedShockId: SuspensionPlatformId = 'floatX2';
  private liveTraceCount = 0;

  /** Survives Live mode overwriting the active buffers, so a pin never mixes the two. */
  private lastTrailRun: CompletedRun | null = null;
  private pinnedBaseline: { readonly ends: RunEnds<PinnedBaselineSnapshot>; readonly isBike: boolean } | null =
    null;

  // Pre-allocated mutable cursors (zero GC inside 60 fps tick())
  private readonly currentSample: TelemetrySampleCursor = createEmptyCursor();
  private readonly ghostSample: TelemetrySampleCursor = createEmptyCursor();
  private readonly bikeSamples: Readonly<Record<SuspensionEnd, TelemetrySampleCursor>> = {
    front: createEmptyCursor(),
    rear: createEmptyCursor(),
  };
  private readonly chassisSample: ChassisSampleCursor = {
    time_s: 0,
    frameHeave_m: 0,
    framePitch_rad: 0,
    riderHeave_m: 0,
    riderPitch_rad: 0,
    frameAccG: 0,
    riderAccG: 0,
  };
  private readonly bikePose: BikePoseSnapshot = {
    chassisHeave_m: 0,
    chassisPitch_rad: 0,
    frontStroke_m: 0,
    rearStroke_m: 0,
    rearRockerAngle_rad: 0,
    rearPivots_mm: undefined,
    riderHeave_m: 0,
    riderPitch_rad: 0,
    frontShaftVel_mps: 0,
    rearShaftVel_mps: 0,
    frontBottomOut: false,
    rearBottomOut: false,
  };

  private readonly travelMarks = { front_m: 0, rear_m: 0, current_m: 0 };
  /** Trail Run samples of each end already folded into its mark. */
  private readonly markedSamples = { front: 0, rear: 0 };
  private liveMarkKey = '';
  private liveMarkTime_s = -Infinity;
  private readonly wheelAngles = { front_rad: 0, rear_rad: 0 };
  private frontWheelTheta_rad: Float32Array | null = null;
  private rearWheelTheta_rad: Float32Array | null = null;

  private readonly lutScratch = createHorstLinkLutSample();
  private readonly rearPivots: Readonly<Record<WheelSetupId, MutableHorstLinkPivots>> = {
    '29er': createHorstLinkPivots('29er'),
    mullet: createHorstLinkPivots('mullet'),
    '27.5': createHorstLinkPivots('27.5'),
  };

  private readonly frameView: {
    mode: SimulationMode;
    playheadTime_s: number;
    duration_s: number;
    current: Readonly<TelemetrySampleCursor>;
    ghost: Readonly<TelemetrySampleCursor> | null;
    bikePose: Readonly<BikePoseSnapshot>;
    liveTraceCount: number;
    travelMarks: TravelMarks;
    wheelAngles: WheelAngles;
  } = {
    mode: 'trailRun',
    playheadTime_s: 0,
    duration_s: 0,
    current: this.currentSample,
    ghost: null,
    bikePose: this.bikePose,
    liveTraceCount: 0,
    travelMarks: this.travelMarks,
    wheelAngles: this.wheelAngles,
  };

  private readonly frameListeners = new Set<FrameListener>();
  private readonly dataListeners = new Set<DataListener>();
  private readonly transportListeners = new Set<TransportListener>();

  public setMode(mode: SimulationMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    this.resetTravelMarks();
    if (mode !== 'trailRun') {
      this.liveTraceCount = 0;
    } else if (this.lastTrailRun) {
      // The live trace has no chassis history to play back: show the last run until the next lands
      this.showRun(this.lastTrailRun);
      return;
    }
    this.notifyTransport();
    this.syncFrameViewAndNotify();
  }

  public play(): void {
    if (this.isPlaying) {
      return;
    }
    if (this.activeSlab && this.playheadTime_s >= this.activeSlab.duration_s) {
      this.playheadTime_s = 0;
    }
    this.isPlaying = true;
    this.notifyTransport();
  }

  public pause(): void {
    if (!this.isPlaying) {
      return;
    }
    this.isPlaying = false;
    this.notifyTransport();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.05, Math.min(2.0, rate));
    if (this.playbackRate === clamped) {
      return;
    }
    this.playbackRate = clamped;
    this.notifyTransport();
  }

  public setLoop(loop: boolean): void {
    if (this.loop === loop) {
      return;
    }
    this.loop = loop;
    this.notifyTransport();
  }

  /**
   * Imperatively scrub timeline playhead to `time_s` (0 React commits).
   */
  public scrubTo(time_s: number): void {
    if (this.mode !== 'trailRun' || !this.activeSlab) {
      return;
    }
    const duration = this.activeSlab.duration_s;
    this.playheadTime_s = time_s <= 0 ? 0 : time_s >= duration ? duration : time_s;
    this.sampleCurrentAndGhost();
    this.updateBikePose();
    this.syncFrameViewAndNotify();
  }

  /**
   * Advance master playback clock from requestAnimationFrame / R3F useFrame (0 React commits).
   */
  public tick(dtWall_s: number): void {
    const safeDt =
      Number.isFinite(dtWall_s) && dtWall_s > 0
        ? Math.min(dtWall_s, MAX_FRAME_DT_S)
        : 0;

    if (this.mode === 'trailRun' && this.activeSlab) {
      if (this.isPlaying && safeDt > 0) {
        const duration = this.activeSlab.duration_s;
        let nextTime = this.playheadTime_s + safeDt * this.playbackRate;
        if (nextTime >= duration) {
          if (this.loop && duration > 0) {
            // The end of the lap is ridden before the playhead wraps
            this.markTrailTravel(duration);
            nextTime = nextTime % duration;
          } else {
            nextTime = duration;
            this.isPlaying = false;
            this.notifyTransport();
          }
        }
        this.playheadTime_s = nextTime;
      }
      this.sampleCurrentAndGhost();
      this.updateBikePose();
      this.syncFrameViewAndNotify();
      return;
    }

    // Live Mode: keep latest sample synced (already pushed by ingestLiveTick)
    this.syncFrameViewAndNotify();
  }

  /**
   * Choose which end of the full bike feeds the graphs, dials and cards. The bike itself, its
   * slabs and the playhead are untouched. A single-end run has no other end to show.
   */
  public selectPlatform(platformId: SuspensionPlatformId): void {
    if (this.selectedPlatformId === platformId) {
      return;
    }
    this.selectedPlatformId = platformId;
    this.selectedEnd = SUSPENSION_MODELS[platformId].end;
    this.showSelectedEnd();
    this.syncCurrentMark();
    this.sampleCurrentAndGhost();
    this.notifyData('curves');
    this.syncFrameViewAndNotify();
  }

  /** Ingest a completed single-end Trail Run (1:1 bench) transferred from the Web Worker. */
  public ingestTrailRun(payload: TrailRunRecord): void {
    const { end } = SUSPENSION_MODELS[payload.tuning.platformId];
    this.lastTrailRun = { ends: { [end]: payload }, bike: null };
    this.showRun(this.lastTrailRun);
  }

  /** Ingest a completed full-bike Trail Run. */
  public ingestBikeRun(run: BikeRunRecord): void {
    const { ends, setup, trail, riderKpis, chassis } = run;
    this.lastTrailRun = {
      ends: {
        front: { ...ends.front, tuning: setup.front, trail, riderKpis },
        rear: { ...ends.rear, tuning: setup.rear, trail, riderKpis },
      },
      bike: { chassis, context: { trail, wheelSetup: setup.front.wheelSetup } },
    };
    this.showRun(this.lastTrailRun);
  }

  private buildWheelAngleTable(slab: TelemetrySlab): Float32Array {
    const n = slab.sampleCount;
    const out = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const dt = Math.max(0, slab.time_s[i]! - slab.time_s[i - 1]!);
      out[i] = out[i - 1]! + 0.5 * (slab.wheelOmega_radps[i - 1]! + slab.wheelOmega_radps[i]!) * dt;
    }
    return out;
  }

  private sampleWheelAngleAtTime(slab: TelemetrySlab, table: Float32Array | null, time_s: number): number {
    if (!table || table.length === 0 || slab.sampleCount === 0) return 0;
    if (table.length === 1) return table[0] ?? 0;
    const t0 = slab.time_s[0] ?? 0;
    const maxIdx = Math.min(table.length, slab.sampleCount) - 1;
    const tEnd = slab.time_s[maxIdx] ?? slab.duration_s;
    const clampedT = time_s <= t0 ? t0 : time_s >= tEnd ? tEnd : time_s;
    const fIdx = (clampedT - t0) * slab.sampleRate_Hz;
    const i0 = Math.max(0, Math.min(maxIdx - 1, Math.floor(fIdx)));
    const alpha = Math.max(0, Math.min(1, fIdx - i0));
    return table[i0]! * (1 - alpha) + table[i0 + 1]! * alpha;
  }

  private showRun(run: CompletedRun): void {
    const { front, rear } = run.ends;
    const single = front ?? rear;
    if (!single) {
      return;
    }
    this.resetTravelMarks();
    if (run.bike && front && rear) {
      this.bikeEnds = { front: { ...front }, rear: { ...rear } };
      this.activeChassis = run.bike.chassis;
      this.activeTrailContext = run.bike.context;
      this.frontWheelTheta_rad = this.buildWheelAngleTable(front.slab);
      this.rearWheelTheta_rad = this.buildWheelAngleTable(rear.slab);
      this.updateRiderLever(front.tuning);
      this.showSelectedEnd();
    } else {
      this.leaveBike();
      const isFront = SUSPENSION_MODELS[single.tuning.platformId].end === 'front';
      this.frontWheelTheta_rad = isFront ? this.buildWheelAngleTable(single.slab) : null;
      this.rearWheelTheta_rad = isFront ? null : this.buildWheelAngleTable(single.slab);
      this.activeSlab = single.slab;
      this.activeStaticSag = single.staticSag;
      this.activeTuning = single.tuning;
      this.setActiveCurves(single.curves);
      this.updatePassiveEndSagIfNeeded(single.tuning);
    }
    this.liveTraceCount = single.slab.sampleCount;
    this.playheadTime_s = Math.min(this.playheadTime_s, single.slab.duration_s);

    this.sampleCurrentAndGhost();
    this.updateBikePose();
    this.notifyData('trailRun');
    this.notifyTransport();
    this.syncFrameViewAndNotify();
  }

  /** Point the displayed-end fields at the selected end of the full bike. */
  private showSelectedEnd(): void {
    const shown = this.bikeEnds?.[this.selectedEnd];
    if (!shown) {
      return;
    }
    this.activeSlab = shown.slab;
    this.activeStaticSag = shown.staticSag;
    this.activeTuning = shown.tuning;
    this.setActiveCurves(shown.curves);
  }

  private leaveBike(): void {
    this.bikeEnds = null;
    this.activeChassis = null;
    this.activeTrailContext = null;
  }

  /** Returns true when the curves really changed; a parameter patch can resend equal ones. */
  private setActiveCurves(curves: StaticCurveData): boolean {
    if (curves === this.activeCurvesRef) {
      return false;
    }
    this.activeCurvesRef = curves;
    const fingerprint = computeCurvesFingerprint(curves);
    if (fingerprint === this.activeCurvesFingerprint) {
      return false;
    }
    this.activeCurves = curves;
    this.activeCurvesFingerprint = fingerprint;
    return true;
  }

  private updateRiderLever(tuning: SuspensionTuningParams): void {
    const key = `${tuning.riderMass_kg}|${tuning.wheelSetup}`;
    if (key !== this.riderLeverKey) {
      this.riderLeverKey = key;
      this.riderLever_m = computeRiderFrameLever_m(tuning.riderMass_kg, tuning.wheelSetup);
    }
  }

  /** Ingest a 60 Hz full-bike Drop Test tick without triggering React re-renders. */
  public ingestBikeLiveTick(payload: {
    readonly ends: Readonly<
      Record<
        SuspensionEnd,
        {
          readonly packet: LiveTelemetryPacket;
          readonly curves: StaticCurveData;
          readonly staticSag: StaticSagResult;
        }
      >
    >;
    readonly chassis: Readonly<ChassisSampleCursor>;
    readonly setup: BikeSetupTuning;
  }): void {
    const channel = (end: SuspensionEnd): BikeEndChannel => ({
      slab: payload.ends[end].packet.traceSlab,
      curves: payload.ends[end].curves,
      staticSag: payload.ends[end].staticSag,
      tuning: payload.setup[end],
    });
    this.bikeEnds = { front: channel('front'), rear: channel('rear') };
    this.activeChassis = null;
    this.activeTrailContext = null;
    const since_s = this.continueLiveRun(
      `bike|${payload.setup.rear.platformId}`,
      payload.ends.front.packet.timestamp_s,
    );
    const dtLive_s = Number.isFinite(since_s)
      ? Math.max(0, payload.ends.front.packet.timestamp_s - since_s)
      : 0;
    this.wheelAngles.front_rad += payload.ends.front.packet.latest.wheelOmega_radps * dtLive_s;
    this.wheelAngles.rear_rad += payload.ends.rear.packet.latest.wheelOmega_radps * dtLive_s;
    for (const end of ENDS) {
      this.markLiveTravel(end, payload.ends[end].packet, since_s);
      copyCursor(payload.ends[end].packet.latest, this.bikeSamples[end]);
    }
    Object.assign(this.chassisSample, payload.chassis);
    this.updateRiderLever(payload.setup.front);

    const shown = payload.ends[this.selectedEnd];
    copyCursor(this.bikeSamples[this.selectedEnd], this.currentSample);
    this.showLiveEnd(shown, payload.setup[this.selectedEnd]);
  }

  /** Ingest a 60 Hz single-end Live Dyno / Drop packet without triggering React re-renders. */
  public ingestLiveTick(payload: {
    readonly packet: LiveTelemetryPacket;
    readonly curves: StaticCurveData;
    readonly staticSag: StaticSagResult;
    readonly tuning: SuspensionTuningParams;
  }): void {
    this.leaveBike();
    this.updatePassiveEndSagIfNeeded(payload.tuning);
    const { platformId } = payload.tuning;
    const since_s = this.continueLiveRun(platformId, payload.packet.timestamp_s);
    const dtLive_s = Number.isFinite(since_s)
      ? Math.max(0, payload.packet.timestamp_s - since_s)
      : 0;
    if (SUSPENSION_MODELS[platformId].end === 'front') {
      this.wheelAngles.front_rad += payload.packet.latest.wheelOmega_radps * dtLive_s;
    } else {
      this.wheelAngles.rear_rad += payload.packet.latest.wheelOmega_radps * dtLive_s;
    }
    this.markLiveTravel(SUSPENSION_MODELS[platformId].end, payload.packet, since_s);
    copyCursor(payload.packet.latest, this.currentSample);
    this.showLiveEnd(payload, payload.tuning);
  }

  /** Publish the displayed end of a live tick, whose sample is already in currentSample. */
  private showLiveEnd(
    payload: {
      readonly packet: LiveTelemetryPacket;
      readonly curves: StaticCurveData;
      readonly staticSag: StaticSagResult;
    },
    tuning: SuspensionTuningParams,
  ): void {
    this.activeSlab = payload.packet.traceSlab;
    this.liveTraceCount = payload.packet.traceSampleCount;
    // Weight and wheel edits move sag without touching the curves (ISS-035)
    const sagChanged = payload.staticSag.staticSag_m !== this.activeStaticSag?.staticSag_m;
    this.activeStaticSag = payload.staticSag;
    this.activeTuning = tuning;
    this.playheadTime_s = payload.packet.timestamp_s;
    this.updateBikePose();
    const curvesChanged = this.setActiveCurves(payload.curves);

    // 'curves' redraws the static chart layers, which include the sag reference lines
    if (curvesChanged || sagChanged) {
      this.notifyData('curves');
    }
    this.notifyData('liveTrace');
    this.syncFrameViewAndNotify();
  }

  /**
   * Pin the last completed Trail Run as Baseline A. Clones underlying TypedArrays so A/B ghosts
   * survive wheel-setup changes, damper swaps, view toggles, and live ticks cleanly. A full-bike
   * run pins both ends; the returned snapshot is the selected one.
   */
  public pinLastTrailRun(
    buildLabel: (tuning: SuspensionTuningParams) => string,
  ): PinnedBaselineSnapshot | null {
    const run = this.lastTrailRun;
    if (!run) {
      return null;
    }
    const ends: RunEnds<PinnedBaselineSnapshot> = {};
    for (const end of ENDS) {
      const record = run.ends[end];
      if (record) {
        ends[end] = {
          slab: cloneSlab(record.slab),
          curves: cloneCurves(record.curves),
          staticSag: { ...record.staticSag },
          kpis: { ...record.kpis },
          riderKpis: record.riderKpis && { ...record.riderKpis },
          tuning: { ...record.tuning },
          trail: { ...record.trail },
          label: buildLabel(record.tuning),
        };
      }
    }
    this.pinnedBaseline = { ends, isBike: run.bike !== null };
    this.sampleCurrentAndGhost();
    this.notifyData('baseline');
    this.syncFrameViewAndNotify();
    return ends[this.selectedEnd] ?? ends.front ?? ends.rear ?? null;
  }

  /** Remove the pinned A/B ghost baseline. */
  public clearBaseline(): void {
    if (!this.pinnedBaseline) {
      return;
    }
    this.pinnedBaseline = null;
    this.notifyData('baseline');
    this.syncFrameViewAndNotify();
  }

  public getActiveSlab(): TelemetrySlab | null {
    return this.activeSlab;
  }

  public getActiveCurves(): StaticCurveData | null {
    return this.activeCurves;
  }

  public getActiveStaticSag(): StaticSagResult | null {
    return this.activeStaticSag;
  }

  public getActiveTuning(): SuspensionTuningParams | null {
    return this.activeTuning;
  }

  /**
   * Baseline A as seen from the selected component. Null when a full-bike baseline was pinned with
   * the other rear shock. A single-end baseline has only one end, so that one is returned.
   */
  public getPinnedBaseline(): PinnedBaselineSnapshot | null {
    if (!this.pinnedBaseline) {
      return null;
    }
    const { ends, isBike } = this.pinnedBaseline;
    if (!isBike) {
      return ends.front ?? ends.rear ?? null;
    }
    const view = ends[this.selectedEnd];
    return view?.tuning.platformId === this.selectedPlatformId ? view : null;
  }

  /** The selected end of the last completed Trail Run (the only end of a single-end run). */
  public getLastTrailRun(): TrailRunRecord | null {
    const run = this.lastTrailRun;
    if (!run) {
      return null;
    }
    return (run.bike ? run.ends[this.selectedEnd] : (run.ends.front ?? run.ends.rear)) ?? null;
  }

  /** Slab of one end of the full bike on screen; null while the single-end model is shown. */
  public getBikeEndSlab(end: SuspensionEnd): TelemetrySlab | null {
    return this.bikeEnds?.[end].slab ?? null;
  }

  /** Trail and wheels of the full-bike Trail Run on screen; null for anything else. */
  public getActiveTrailContext(): ActiveTrailContext | null {
    return this.mode === 'trailRun' ? this.activeTrailContext : null;
  }

  public getLiveTraceCount(): number {
    return this.liveTraceCount;
  }

  public getFrameView(): PlaybackFrameView {
    return this.frameView;
  }

  public getTransportSnapshot(): TransportSnapshot {
    return {
      isPlaying: this.isPlaying,
      playbackRate: this.playbackRate,
      loop: this.loop,
      duration_s: this.activeSlab?.duration_s ?? 0,
      mode: this.mode,
    };
  }

  public subscribeFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  }

  public subscribeData(listener: DataListener): () => void {
    this.dataListeners.add(listener);
    return () => {
      this.dataListeners.delete(listener);
    };
  }

  public subscribeTransport(listener: TransportListener): () => void {
    this.transportListeners.add(listener);
    listener(this.getTransportSnapshot());
    return () => {
      this.transportListeners.delete(listener);
    };
  }

  private updatePassiveEndSagIfNeeded(tuning: SuspensionTuningParams): void {
    const passiveId = passivePlatformFor(tuning.platformId, this.fittedShockId);
    const key = `${passiveId}|${tuning.riderMass_kg.toFixed(2)}|${tuning.wheelSetup}`;
    const stored = this.platformSetups[passiveId];
    if (key === this.lastPassiveKey && stored === this.lastPassiveSetup) {
      return;
    }
    this.lastPassiveKey = key;
    this.lastPassiveSetup = stored;
    this.passiveEndSag_m = computePassiveEndSag_m(tuning, passiveId, stored);
  }

  /** Low-frequency: the stored setups, which define the passive end of the single-end model. */
  public setPlatformSetups(
    setups: Readonly<Partial<Record<SuspensionPlatformId, SuspensionTuningParams>>>,
    fittedShockId: SuspensionPlatformId = 'floatX2',
  ): void {
    this.platformSetups = setups;
    this.fittedShockId = fittedShockId;
    if (!this.activeTuning || this.bikeEnds) {
      return;
    }
    this.updatePassiveEndSagIfNeeded(this.activeTuning);
    this.updateBikePose();
    this.syncFrameViewAndNotify();
  }

  private resetTravelMarks(): void {
    this.travelMarks.front_m = 0;
    this.travelMarks.rear_m = 0;
    this.travelMarks.current_m = 0;
    this.markedSamples.front = 0;
    this.markedSamples.rear = 0;
    this.liveMarkTime_s = -Infinity;
    this.wheelAngles.front_rad = 0;
    this.wheelAngles.rear_rad = 0;
  }

  private raiseTravelMark(end: SuspensionEnd, stroke_m: number): void {
    const key = end === 'front' ? 'front_m' : 'rear_m';
    if (stroke_m > this.travelMarks[key]) {
      this.travelMarks[key] = stroke_m;
    }
  }

  private syncCurrentMark(): void {
    const platformId = this.activeTuning?.platformId ?? 'fox38';
    this.travelMarks.current_m =
      platformId === 'fox38' ? this.travelMarks.front_m : this.travelMarks.rear_m;
  }

  /** Every solved sample up to `time_s`, so a peak between two drawn frames still counts. */
  private markTrailTravel(time_s: number): void {
    if (this.bikeEnds) {
      this.markSlabTravel('front', this.bikeEnds.front.slab, time_s);
      this.markSlabTravel('rear', this.bikeEnds.rear.slab, time_s);
    } else if (this.activeSlab && this.activeTuning) {
      const { end } = SUSPENSION_MODELS[this.activeTuning.platformId];
      this.markSlabTravel(end, this.activeSlab, time_s);
    }
  }

  private markSlabTravel(end: SuspensionEnd, slab: TelemetrySlab, time_s: number): void {
    const reached = Math.min(
      slab.sampleCount,
      Math.floor((time_s - (slab.time_s[0] ?? 0)) * slab.sampleRate_Hz) + 1,
    );
    for (let i = this.markedSamples[end]; i < reached; i += 1) {
      this.raiseTravelMark(end, slab.stroke_m[i]!);
    }
    this.markedSamples[end] = Math.max(this.markedSamples[end], reached);
  }

  /** Start over when the session or its clock restarted; returns the time already folded in. */
  private continueLiveRun(key: string, timestamp_s: number): number {
    if (key !== this.liveMarkKey || timestamp_s < this.liveMarkTime_s) {
      this.resetTravelMarks();
      this.liveMarkKey = key;
    }
    const since_s = this.liveMarkTime_s;
    this.liveMarkTime_s = timestamp_s;
    return since_s;
  }

  /** The trace samples newer than the last tick, plus the latest one. */
  private markLiveTravel(end: SuspensionEnd, packet: LiveTelemetryPacket, since_s: number): void {
    const { traceSlab, traceSampleCount, latest } = packet;
    for (let i = traceSampleCount - 1; i >= 0 && traceSlab.time_s[i]! > since_s; i -= 1) {
      this.raiseTravelMark(end, traceSlab.stroke_m[i]!);
    }
    this.raiseTravelMark(end, latest.stroke_m);
  }

  private sampleCurrentAndGhost(): void {
    if (this.mode === 'trailRun') {
      this.markTrailTravel(this.playheadTime_s);
    }
    if (this.bikeEnds) {
      if (this.mode === 'trailRun' && this.activeChassis) {
        sampleSlabAtTime(this.bikeEnds.front.slab, this.playheadTime_s, this.bikeSamples.front);
        sampleSlabAtTime(this.bikeEnds.rear.slab, this.playheadTime_s, this.bikeSamples.rear);
        sampleChassisAtTime(this.activeChassis, this.playheadTime_s, this.chassisSample);
        this.wheelAngles.front_rad = this.sampleWheelAngleAtTime(
          this.bikeEnds.front.slab,
          this.frontWheelTheta_rad,
          this.playheadTime_s,
        );
        this.wheelAngles.rear_rad = this.sampleWheelAngleAtTime(
          this.bikeEnds.rear.slab,
          this.rearWheelTheta_rad,
          this.playheadTime_s,
        );
      }
      copyCursor(this.bikeSamples[this.selectedEnd], this.currentSample);
    } else if (this.activeSlab && this.mode === 'trailRun') {
      sampleSlabAtTime(this.activeSlab, this.playheadTime_s, this.currentSample);
      this.wheelAngles.front_rad = this.sampleWheelAngleAtTime(
        this.activeSlab,
        this.frontWheelTheta_rad,
        this.playheadTime_s,
      );
      this.wheelAngles.rear_rad = this.sampleWheelAngleAtTime(
        this.activeSlab,
        this.rearWheelTheta_rad,
        this.playheadTime_s,
      );
    }
    const pinned = this.getPinnedBaseline();
    if (pinned) {
      const ghostTime = Math.min(this.playheadTime_s, pinned.slab.duration_s);
      sampleSlabAtTime(pinned.slab, ghostTime, this.ghostSample);
    }
  }

  private updateBikePose(): void {
    this.solveBikePose();
    this.raiseTravelMark('front', this.bikePose.frontStroke_m);
    this.raiseTravelMark('rear', this.bikePose.rearStroke_m);
    this.syncCurrentMark();
  }

  private solveBikePose(): void {
    const wheelSetup = this.activeTuning?.wheelSetup ?? '29er';
    const lut = getHorstLinkLut(wheelSetup);
    const pose = this.bikePose;
    const isFrontActive = (this.activeTuning?.platformId ?? 'fox38') === 'fox38';

    if (this.bikeEnds) {
      const { front, rear } = this.bikeSamples;
      const chassis = this.chassisSample;
      pose.frontStroke_m = front.stroke_m;
      pose.rearStroke_m = rear.stroke_m;
      pose.frontShaftVel_mps = front.shaftVel_mps;
      pose.rearShaftVel_mps = rear.shaftVel_mps;
      pose.frontBottomOut = front.bottomOutActive;
      pose.rearBottomOut = rear.bottomOutActive;
      pose.riderPitch_rad = chassis.riderPitch_rad - chassis.framePitch_rad;
      pose.riderHeave_m =
        chassis.riderHeave_m -
        (chassis.frameHeave_m + this.riderLever_m * chassis.framePitch_rad);
      this.solvePose(
        lut,
        wheelSetup,
        rear.rockerAngle_rad,
        // The drawn tyres are rigid, so a squashed one sits on the terrain instead of below it
        Math.max(front.unsprungZ_m, front.terrainZ_m),
        Math.max(rear.unsprungZ_m, rear.terrainZ_m),
      );
      return;
    }

    pose.riderHeave_m = 0;
    pose.riderPitch_rad = 0;
    pose.frontShaftVel_mps = isFrontActive ? this.currentSample.shaftVel_mps : 0;
    pose.rearShaftVel_mps = isFrontActive ? 0 : this.currentSample.shaftVel_mps;
    pose.frontBottomOut = isFrontActive && this.currentSample.bottomOutActive;
    pose.rearBottomOut = !isFrontActive && this.currentSample.bottomOutActive;

    let rockerAngle_rad: number;
    if (isFrontActive) {
      this.bikePose.frontStroke_m = this.currentSample.stroke_m;
      this.bikePose.rearStroke_m = this.passiveEndSag_m;
      lut.evaluateFromStrokeInto(this.passiveEndSag_m * 1000, this.lutScratch);
      rockerAngle_rad = this.lutScratch.rockerAngle_rad;
    } else {
      this.bikePose.frontStroke_m = this.passiveEndSag_m;
      this.bikePose.rearStroke_m = this.currentSample.stroke_m;
      // 1:1 bench telemetry carries no linkage angle (rocker = 0): derive it from shock stroke so
      // the 4-bar closes onto the drawn shock (ISS-005).
      const isDirectBench =
        this.mode === 'liveDyno' || this.activeTuning?.rigMode === 'directBench';
      if (isDirectBench) {
        lut.evaluateFromStrokeInto(this.currentSample.stroke_m * 1000, this.lutScratch);
        rockerAngle_rad = this.lutScratch.rockerAngle_rad;
      } else {
        rockerAngle_rad = this.currentSample.rockerAngle_rad;
      }
    }

    // The dyno clamps the chassis and drives the wheel, so its wheel height is not a ground
    // clearance. Otherwise both wheels carry the active one's clearance: this model has no pitch.
    const clearance_m =
      this.mode === 'liveDyno'
        ? 0
        : Math.max(0, this.currentSample.unsprungZ_m - this.currentSample.terrainZ_m);
    this.solvePose(lut, wheelSetup, rockerAngle_rad, clearance_m, clearance_m);
  }

  /**
   * Close the rear linkage at `rockerAngle_rad`, then find the rigid-chassis heave and pitch that
   * put the bottom of each tyre at its given height [m]. Closed form, no small-angle error.
   */
  private solvePose(
    lut: ReturnType<typeof getHorstLinkLut>,
    wheelSetup: WheelSetupId,
    rockerAngle_rad: number,
    frontTyreZ_m: number,
    rearTyreZ_m: number,
  ): void {
    const geom = lut.geometry;
    const pivots = this.rearPivots[wheelSetup];
    lut.evaluatePivotsInto(rockerAngle_rad, pivots);
    this.bikePose.rearRockerAngle_rad = rockerAngle_rad;
    this.bikePose.rearPivots_mm = pivots;

    const { frontStroke_m } = this.bikePose;
    const frontRadius_m = geom.frontWheelRadius_mm * 1e-3;
    const bbHeight_m = geom.bbHeight_mm * 1e-3;

    // Axles relative to the bottom bracket, which is the heave / pitch origin of the 3D rig
    const frontX_m =
      (geom.pAxle0.x + geom.wheelbase_mm) * 1e-3 - frontStroke_m * Math.cos(geom.hta_rad);
    const frontY_m = frontRadius_m - bbHeight_m + frontStroke_m * Math.sin(geom.hta_rad);
    const dx_m = frontX_m - pivots.axle.x * 1e-3;
    const dy_m = frontY_m - pivots.axle.y * 1e-3;

    // dx * sin(pitch) + dy * cos(pitch) = height difference between the axles
    const axleRise_m =
      frontTyreZ_m + frontRadius_m - (rearTyreZ_m + geom.rearWheelRadius_mm * 1e-3);
    const sine = Math.max(-1, Math.min(1, axleRise_m / Math.hypot(dx_m, dy_m)));
    const pitch_rad = Math.asin(sine) - Math.atan2(dy_m, dx_m);

    this.bikePose.chassisPitch_rad = pitch_rad;
    this.bikePose.chassisHeave_m =
      frontTyreZ_m +
      frontRadius_m -
      bbHeight_m -
      (frontX_m * Math.sin(pitch_rad) + frontY_m * Math.cos(pitch_rad));
  }

  private syncFrameViewAndNotify(): void {
    this.frameView.mode = this.mode;
    this.frameView.playheadTime_s = this.playheadTime_s;
    this.frameView.duration_s = this.activeSlab?.duration_s ?? 0;
    // The baseline is a Trail Run trace, so it has no meaning on the Live clock (ISS-033)
    this.frameView.ghost =
      this.mode === 'trailRun' && this.getPinnedBaseline() ? this.ghostSample : null;
    this.frameView.liveTraceCount = this.liveTraceCount;

    for (const listener of this.frameListeners) {
      listener(this.frameView);
    }
  }

  private notifyData(reason: DataChangeReason): void {
    for (const listener of this.dataListeners) {
      listener(reason);
    }
  }

  private notifyTransport(): void {
    const snap = this.getTransportSnapshot();
    for (const listener of this.transportListeners) {
      listener(snap);
    }
  }
}

export const playbackController = new PlaybackController();
