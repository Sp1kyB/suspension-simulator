/**
 * Root Application Shell & End-to-End Physics/Telemetry/3D Wiring (M5-01)
 * Connects low-frequency Zustand configuration state to the dedicated PhysicsWorkerClient
 * and routes worker outputs directly into the zero-commit PlaybackController singleton.
 */

import { useCallback, useEffect, useRef } from 'react';
import { SimViewportCanvas } from './scene/SimViewportCanvas';
import { buildBikeSetup, isSameBikeSetup, usesFullBikeModel } from './store/bikeSetup';
import { buildComparisonContext, useSimConfigStore } from './store/useSimConfigStore';
import { createFrameCoalescer } from './telemetry/frameCoalescer';
import { playbackController } from './telemetry/playbackController';
import type {
  BikeSetupTuning,
  SimulationMode,
  SuspensionTuningParams,
  TrailRunConfig,
} from './types/contracts';
import { DashboardLayout } from './ui/DashboardLayout';
import {
  type BikeLiveTickResponse,
  type LiveTickResponse,
  getPhysicsWorkerClient,
} from './worker/workerClient';

/** The full-bike drop has one session: it takes a new shock, wheels or rider without restarting. */
const BIKE_DROP_KEY = 'liveDrop|bike';

function buildLiveStructuralKey(
  mode: Exclude<SimulationMode, 'trailRun'>,
  tuning: SuspensionTuningParams,
): string {
  return `${mode}|${tuning.platformId}|${tuning.damperVariantId}|${tuning.wheelSetup}|${tuning.rigMode}`;
}

function clearWorkerError(): void {
  const state = useSimConfigStore.getState();
  if (state.workerError !== null) {
    state.setWorkerError(null);
  }
}

export default function App() {
  const simulationMode = useSimConfigStore((s) => s.simulationMode);
  const tuning = useSimConfigStore((s) => s.tuning);
  const perPlatformTuning = useSimConfigStore((s) => s.perPlatformTuning);
  const fittedShockId = useSimConfigStore((s) => s.fittedShockId);
  const trail = useSimConfigStore((s) => s.trail);
  const liveDyno = useSimConfigStore((s) => s.liveDyno);
  const liveDynoRunning = useSimConfigStore((s) => s.liveDynoRunning);

  // Tracks active live worker session structural key; null when no live session is running.
  const activeLiveKeyRef = useRef<string | null>(null);
  // Tracks last dispatched Trail Run inputs so unrelated live state updates never re-trigger precompute.
  const lastTrailJobRef = useRef<
    | { readonly tuning: SuspensionTuningParams; readonly trail: TrailRunConfig }
    | { readonly setup: BikeSetupTuning; readonly trail: TrailRunConfig }
    | null
  >(null);
  // Setup the running full-bike drop was last given.
  const liveSetupRef = useRef<BikeSetupTuning | null>(null);

  // Mount lifecycle: attach PhysicsWorkerClient listeners & clean up without disposing singleton
  useEffect(() => {
    const client = getPhysicsWorkerClient();

    const unsubRunComplete = client.onRunComplete((msg, job) => {
      const state = useSimConfigStore.getState();
      // A solve that lands after a mode switch must not touch Live state
      if (state.simulationMode !== 'trailRun') {
        return;
      }
      playbackController.ingestTrailRun({
        slab: msg.slab,
        curves: msg.curves,
        staticSag: msg.staticSag,
        tuning: job.tuning,
        trail: job.trail,
        kpis: msg.kpis,
      });
      state.setRunResult({
        // Mid-drag results lag the dials; the store already holds the sag of the current tuning
        staticSag: job.tuning === state.tuning ? msg.staticSag : state.staticSag,
        kpis: msg.kpis,
        computeTime_ms: msg.computeTime_ms,
        context: buildComparisonContext(job.tuning, job.trail),
      });
      if (client.hasPendingPrecompute()) {
        state.setIsComputing(true);
      }
    });

    const unsubBikeRunComplete = client.onBikeRunComplete((msg, job) => {
      const state = useSimConfigStore.getState();
      if (state.simulationMode !== 'trailRun') {
        return;
      }
      playbackController.ingestBikeRun({ ...msg, setup: job.setup, trail: job.trail });
      const end = state.tuning.platformId === 'fox38' ? 'front' : 'rear';
      state.setRunResult({
        // The store already holds the sag of the current dials, which a mid-drag result lags
        staticSag: state.staticSag,
        kpis: msg.ends[end].kpis,
        riderKpis: msg.riderKpis,
        computeTime_ms: msg.computeTime_ms,
        context: buildComparisonContext(job.setup[end], job.trail),
      });
      if (client.hasPendingPrecompute()) {
        state.setIsComputing(true);
      }
    });

    // Zero-Commit Rule: NEVER invoke React or Zustand setState inside 60 Hz onLiveTick.
    // The worker ticks at 60 Hz whether or not the page keeps up. Publishing only the newest tick
    // once per frame stops a slow machine from queueing chart redraws until it stops responding
    // (#135). No sample is lost: workerClient has already added every batch to the trace.
    const liveTicks = createFrameCoalescer<LiveTickResponse>((msg) => {
      const state = useSimConfigStore.getState();
      // A tick already on its way when the model changed must not replace the full bike
      if (state.simulationMode === 'trailRun' || liveSetupRef.current) {
        return;
      }
      playbackController.ingestLiveTick({
        packet: msg.packet,
        curves: msg.curves,
        staticSag: msg.staticSag,
        tuning: state.tuning,
      });
    });
    const unsubLiveTick = client.onLiveTick(liveTicks.push);

    const bikeTicks = createFrameCoalescer<BikeLiveTickResponse>((msg) => {
      const setup = liveSetupRef.current;
      if (setup) {
        playbackController.ingestBikeLiveTick({ ends: msg.ends, chassis: msg.chassis, setup });
      }
    });
    const unsubBikeLiveTick = client.onBikeLiveTick(bikeTicks.push);

    const unsubError = client.onError((msg) => {
      const state = useSimConfigStore.getState();
      state.setWorkerError(msg.message);
      if (client.hasPendingPrecompute()) {
        state.setIsComputing(true);
      }
    });

    return () => {
      unsubRunComplete();
      unsubBikeRunComplete();
      unsubLiveTick();
      liveTicks.cancel();
      bikeTicks.cancel();
      unsubBikeLiveTick();
      unsubError();
      activeLiveKeyRef.current = null;
      lastTrailJobRef.current = null;
      liveSetupRef.current = null;
      client.stopLive();
    };
  }, []);

  // Low-frequency config synchronization: Trail Run precompute vs. Live start/patch/stop
  useEffect(() => {
    const client = getPhysicsWorkerClient();
    playbackController.setMode(simulationMode);
    playbackController.selectPlatform(tuning.platformId);
    // Selecting a component rebuilds an equal setup, so below it asks the worker for nothing
    const setup = usesFullBikeModel(simulationMode, tuning)
      ? buildBikeSetup(tuning, perPlatformTuning, fittedShockId)
      : null;

    if (simulationMode === 'trailRun') {
      liveSetupRef.current = null;
      if (activeLiveKeyRef.current !== null) {
        client.stopLive();
        activeLiveKeyRef.current = null;
      }
      const prevJob = lastTrailJobRef.current;
      if (setup) {
        const isSameJob =
          prevJob?.trail === trail && 'setup' in prevJob && isSameBikeSetup(prevJob.setup, setup);
        if (!isSameJob) {
          lastTrailJobRef.current = { setup, trail };
          useSimConfigStore.getState().setIsComputing(true);
          client.requestPrecomputeBikeRun(setup, trail);
        }
        return;
      }
      const isSameJob =
        prevJob?.trail === trail && 'tuning' in prevJob && prevJob.tuning === tuning;
      if (!isSameJob) {
        lastTrailJobRef.current = { tuning, trail };
        useSimConfigStore.getState().setIsComputing(true);
        client.requestPrecomputeRun(tuning, trail);
      }
      return;
    }

    lastTrailJobRef.current = null;
    // startLive drops any Trail Run solve still in flight, so nothing is computing any more
    useSimConfigStore.getState().setIsComputing(false);

    if (setup) {
      const prevSetup = liveSetupRef.current;
      if (activeLiveKeyRef.current !== BIKE_DROP_KEY) {
        activeLiveKeyRef.current = BIKE_DROP_KEY;
        liveSetupRef.current = setup;
        clearWorkerError();
        client.startLiveBike(setup, useSimConfigStore.getState().liveDrop);
      } else if (!prevSetup || !isSameBikeSetup(prevSetup, setup)) {
        liveSetupRef.current = setup;
        clearWorkerError();
        client.patchLiveBikeParams(setup);
      }
      return;
    }

    liveSetupRef.current = null;
    // Any live edit rebuilds a session lost to an error, so its message no longer applies
    clearWorkerError();
    const nextLiveKey = buildLiveStructuralKey(simulationMode, tuning);
    if (activeLiveKeyRef.current !== nextLiveKey) {
      const currentLiveDrop = useSimConfigStore.getState().liveDrop;
      client.startLive(simulationMode, tuning, currentLiveDrop, liveDyno);
      activeLiveKeyRef.current = nextLiveKey;
    } else {
      client.patchLiveParams(tuning, liveDyno);
    }
    // A paused shaker keeps its session so dial and model edits still reach the curves and pose
    client.setLivePaused(simulationMode === 'liveDyno' && !liveDynoRunning);
  }, [
    simulationMode,
    tuning,
    perPlatformTuning,
    fittedShockId,
    trail,
    liveDyno,
    liveDynoRunning,
  ]);

  const handleTriggerDrop = useCallback((dropHeight_m: number) => {
    clearWorkerError();
    getPhysicsWorkerClient().triggerDrop(dropHeight_m);
  }, []);

  return (
    <DashboardLayout
      viewportSlot={<SimViewportCanvas driveClock={true} />}
      onTriggerDrop={handleTriggerDrop}
    />
  );
}
