/**
 * Non-React Imperative PlaybackController Singleton (M3-02)
 * Owns active/pinned SoA TelemetrySlabs, StaticCurveData, playhead clock, and
 * 60 fps zero-allocation subscriber notifications OUTSIDE React / Zustand state.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2, §3.3
 */

import { getDefaultTuningForPlatform } from '../data/models';
import type { FrameGeometrySpec } from '../physics/constants/frameGeometry';
import {
  type MutableHorstLinkPivots,
  createHorstLinkLutSample,
  createHorstLinkPivots,
  getHorstLinkLut,
} from '../physics/kinematics/horstLinkSolver';
import { solveStaticSag } from '../physics/solvers/staticSagSolver';
import type {
  BikePoseSnapshot,
  LiveTelemetryPacket,
  RunKpiSummary,
  SimulationMode,
  StaticCurveData,
  StaticSagResult,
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

/** One completed Trail Run solve: trace, curves, KPIs and the inputs that produced them. */
export interface TrailRunRecord {
  readonly slab: TelemetrySlab;
  readonly curves: StaticCurveData;
  readonly staticSag: StaticSagResult;
  readonly tuning: SuspensionTuningParams;
  readonly trail: TrailRunConfig;
  readonly kpis: RunKpiSummary;
}

export interface PinnedBaselineSnapshot extends TrailRunRecord {
  readonly label: string;
}

export interface PlaybackFrameView {
  readonly mode: SimulationMode;
  readonly playheadTime_s: number;
  readonly duration_s: number;
  readonly current: Readonly<TelemetrySampleCursor>;
  readonly ghost: Readonly<TelemetrySampleCursor> | null;
  readonly bikePose: Readonly<BikePoseSnapshot>;
  readonly liveTraceCount: number;
}

export type FrameListener = (frame: PlaybackFrameView) => void;
export type DataListener = (reason: DataChangeReason) => void;
export type TransportListener = (transport: TransportSnapshot) => void;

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

/** The unselected suspension end drawn (and held at sag) in Full Bike mode. */
export function passivePlatformFor(platformId: SuspensionPlatformId): SuspensionPlatformId {
  return platformId === 'fox38' ? 'floatX2' : 'fox38';
}

/**
 * Compute passive end static sag [m] in 2-DOF MVP so the unselected suspension end
 * sits at the static sag of the user's stored setup for it (ISS-047).
 */
function computePassiveEndSag_m(
  tuning: SuspensionTuningParams,
  stored: SuspensionTuningParams | undefined,
): number {
  const base =
    stored ?? getDefaultTuningForPlatform(passivePlatformFor(tuning.platformId), tuning.riderMass_kg);
  return solveStaticSag({
    ...base,
    riderMass_kg: tuning.riderMass_kg,
    wheelSetup: tuning.wheelSetup,
    rigMode: 'inFrame',
  }).staticSag_m;
}

/**
 * O(1) index lookup + linear interpolation across all 14 SoA Float32 channels.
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
  out.bottomOutActive = out.strokePct >= 98.0;
  out.airborne = out.tyreForce_N <= 1e-3;
}

export class PlaybackController {
  private mode: SimulationMode = 'trailRun';
  private isPlaying = true;
  private playbackRate = 1.0;
  private loop = true;
  private playheadTime_s = 0;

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
  private liveTraceCount = 0;

  /** Survives Live mode overwriting the active buffers, so a pin never mixes the two. */
  private lastTrailRun: TrailRunRecord | null = null;
  private pinnedBaseline: PinnedBaselineSnapshot | null = null;

  // Pre-allocated mutable cursors (zero GC inside 60 fps tick())
  private readonly currentSample: TelemetrySampleCursor = createEmptyCursor();
  private readonly ghostSample: TelemetrySampleCursor = createEmptyCursor();
  private readonly liveLatestSample: TelemetrySampleCursor = createEmptyCursor();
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

  private readonly lutScratch = createHorstLinkLutSample();
  private readonly rearPivots: Readonly<Record<WheelSetupId, MutableHorstLinkPivots>> = {
    '29er': createHorstLinkPivots('29er'),
    mullet: createHorstLinkPivots('mullet'),
  };

  private readonly frameView: {
    mode: SimulationMode;
    playheadTime_s: number;
    duration_s: number;
    current: Readonly<TelemetrySampleCursor>;
    ghost: Readonly<TelemetrySampleCursor> | null;
    bikePose: Readonly<BikePoseSnapshot>;
    liveTraceCount: number;
  } = {
    mode: 'trailRun',
    playheadTime_s: 0,
    duration_s: 0,
    current: this.currentSample,
    ghost: null,
    bikePose: this.bikePose,
    liveTraceCount: 0,
  };

  private readonly frameListeners = new Set<FrameListener>();
  private readonly dataListeners = new Set<DataListener>();
  private readonly transportListeners = new Set<TransportListener>();

  public setMode(mode: SimulationMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    if (mode !== 'trailRun') {
      this.liveTraceCount = 0;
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

  /** Ingest a completed deterministic Trail Run slab transferred from the Web Worker. */
  public ingestTrailRun(payload: TrailRunRecord): void {
    this.lastTrailRun = payload;
    this.activeSlab = payload.slab;
    this.activeCurves = payload.curves;
    this.activeCurvesRef = payload.curves;
    this.activeCurvesFingerprint = computeCurvesFingerprint(payload.curves);
    this.activeStaticSag = payload.staticSag;
    this.activeTuning = payload.tuning;
    this.liveTraceCount = payload.slab.sampleCount;
    this.updatePassiveEndSagIfNeeded(payload.tuning);

    const duration = payload.slab.duration_s;
    if (this.playheadTime_s > duration) {
      this.playheadTime_s = Math.min(this.playheadTime_s, duration);
    }

    this.sampleCurrentAndGhost();
    this.updateBikePose();
    this.notifyData('trailRun');
    this.notifyTransport();
    this.syncFrameViewAndNotify();
  }

  /** Ingest a 60 Hz Live Dyno / Drop streaming packet without triggering React re-renders. */
  public ingestLiveTick(payload: {
    readonly packet: LiveTelemetryPacket;
    readonly curves: StaticCurveData;
    readonly staticSag: StaticSagResult;
    readonly tuning: SuspensionTuningParams;
  }): void {
    copyCursor(payload.packet.latest, this.liveLatestSample);
    this.activeSlab = payload.packet.traceSlab;
    this.liveTraceCount = payload.packet.traceSampleCount;
    // Weight and wheel edits move sag without touching the curves (ISS-035)
    const sagChanged = payload.staticSag.staticSag_m !== this.activeStaticSag?.staticSag_m;
    this.activeStaticSag = payload.staticSag;
    this.activeTuning = payload.tuning;
    this.playheadTime_s = payload.packet.timestamp_s;
    this.updatePassiveEndSagIfNeeded(payload.tuning);

    copyCursor(this.liveLatestSample, this.currentSample);
    this.updateBikePose();

    let curvesChanged = false;
    if (payload.curves !== this.activeCurvesRef) {
      const nextFp = computeCurvesFingerprint(payload.curves);
      if (nextFp !== this.activeCurvesFingerprint) {
        this.activeCurves = payload.curves;
        this.activeCurvesRef = payload.curves;
        this.activeCurvesFingerprint = nextFp;
        curvesChanged = true;
      } else {
        this.activeCurvesRef = payload.curves;
      }
    }

    // 'curves' redraws the static chart layers, which include the sag reference lines
    if (curvesChanged || sagChanged) {
      this.notifyData('curves');
    }
    this.notifyData('liveTrace');
    this.syncFrameViewAndNotify();
  }

  /**
   * Pin the last completed Trail Run as Baseline A. Clones underlying TypedArrays so A/B ghosts
   * survive wheel-setup changes, damper swaps, view toggles, and live ticks cleanly.
   */
  public pinLastTrailRun(
    buildLabel: (tuning: SuspensionTuningParams) => string,
  ): PinnedBaselineSnapshot | null {
    const run = this.lastTrailRun;
    if (!run) {
      return null;
    }
    const snapshot: PinnedBaselineSnapshot = {
      slab: cloneSlab(run.slab),
      curves: cloneCurves(run.curves),
      staticSag: { ...run.staticSag },
      kpis: { ...run.kpis },
      tuning: { ...run.tuning },
      trail: { ...run.trail },
      label: buildLabel(run.tuning),
    };
    this.pinnedBaseline = snapshot;
    this.sampleCurrentAndGhost();
    this.notifyData('baseline');
    this.syncFrameViewAndNotify();
    return snapshot;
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

  public getPinnedBaseline(): PinnedBaselineSnapshot | null {
    return this.pinnedBaseline;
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
    const key = `${tuning.platformId}|${tuning.riderMass_kg.toFixed(2)}|${tuning.wheelSetup}`;
    const stored = this.platformSetups[passivePlatformFor(tuning.platformId)];
    if (key === this.lastPassiveKey && stored === this.lastPassiveSetup) {
      return;
    }
    this.lastPassiveKey = key;
    this.lastPassiveSetup = stored;
    this.passiveEndSag_m = computePassiveEndSag_m(tuning, stored);
  }

  /** Low-frequency: the user's stored per-platform setups, which define the passive end. */
  public setPlatformSetups(
    setups: Readonly<Partial<Record<SuspensionPlatformId, SuspensionTuningParams>>>,
  ): void {
    this.platformSetups = setups;
    if (!this.activeTuning) {
      return;
    }
    this.updatePassiveEndSagIfNeeded(this.activeTuning);
    this.updateBikePose();
    this.syncFrameViewAndNotify();
  }

  private sampleCurrentAndGhost(): void {
    if (this.activeSlab && this.mode === 'trailRun') {
      sampleSlabAtTime(this.activeSlab, this.playheadTime_s, this.currentSample);
    }
    if (this.pinnedBaseline?.slab) {
      const ghostTime = Math.min(this.playheadTime_s, this.pinnedBaseline.slab.duration_s);
      sampleSlabAtTime(this.pinnedBaseline.slab, ghostTime, this.ghostSample);
    }
  }

  private updateBikePose(): void {
    const wheelSetup = this.activeTuning?.wheelSetup ?? '29er';
    const lut = getHorstLinkLut(wheelSetup);
    const isFrontActive = (this.activeTuning?.platformId ?? 'fox38') === 'fox38';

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

    const pivots = this.rearPivots[wheelSetup];
    lut.evaluatePivotsInto(rockerAngle_rad, pivots);
    this.bikePose.rearRockerAngle_rad = rockerAngle_rad;
    this.bikePose.rearPivots_mm = pivots;
    this.solveChassisPose(lut.geometry, pivots);
  }

  /**
   * Closed-form rigid-chassis heave and pitch that put both tyres at the same ground clearance.
   * The drawn tyres are rigid, so a loaded (deflected) tyre sits flush on the ground plane. In
   * flight both wheels carry the active wheel's clearance: the 2-DOF model has no pitch dynamics.
   */
  private solveChassisPose(geom: FrameGeometrySpec, pivots: MutableHorstLinkPivots): void {
    const { frontStroke_m } = this.bikePose;
    const frontRadius_m = geom.frontWheelRadius_mm * 1e-3;
    const bbHeight_m = geom.bbHeight_mm * 1e-3;

    // Axles relative to the bottom bracket, which is the heave / pitch origin of the 3D rig
    const frontX_m =
      (geom.pAxle0.x + geom.wheelbase_mm) * 1e-3 - frontStroke_m * Math.cos(geom.hta_rad);
    const frontY_m = frontRadius_m - bbHeight_m + frontStroke_m * Math.sin(geom.hta_rad);
    const dx_m = frontX_m - pivots.axle.x * 1e-3;
    const dy_m = frontY_m - pivots.axle.y * 1e-3;

    // dx * sin(pitch) + dy * cos(pitch) = frontRadius - rearRadius
    const radiusDiff_m = frontRadius_m - geom.rearWheelRadius_mm * 1e-3;
    const pitch_rad = Math.asin(radiusDiff_m / Math.hypot(dx_m, dy_m)) - Math.atan2(dy_m, dx_m);

    // The dyno clamps the chassis and drives the wheel, so its wheel height is not a ground clearance
    const clearance_m =
      this.mode === 'liveDyno'
        ? 0
        : Math.max(0, this.currentSample.unsprungZ_m - this.currentSample.terrainZ_m);

    this.bikePose.chassisPitch_rad = pitch_rad;
    this.bikePose.chassisHeave_m =
      clearance_m +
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
      this.mode === 'trailRun' && this.pinnedBaseline?.slab ? this.ghostSample : null;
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
