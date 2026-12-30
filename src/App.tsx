/**
 * Root Application Shell & End-to-End Physics/Telemetry/3D Wiring (M5-01)
 * Connects low-frequency Zustand configuration state to the dedicated PhysicsWorkerClient
 * and routes worker outputs directly into the zero-commit PlaybackController singleton.
 */

import { useCallback, useEffect, useRef } from 'react';
import { SimViewportCanvas } from './scene/SimViewportCanvas';
import { useSimConfigStore } from './store/useSimConfigStore';
import { playbackController } from './telemetry/playbackController';
import type {
  SimulationMode,
  SuspensionTuningParams,
  TrailRunConfig,
} from './types/contracts';
import { DashboardLayout } from './ui/DashboardLayout';
import { getPhysicsWorkerClient } from './worker/workerClient';

function buildLiveStructuralKey(
  mode: Exclude<SimulationMode, 'trailRun'>,
  tuning: SuspensionTuningParams,
): string {
  return `${mode}|${tuning.platformId}|${tuning.damperVariantId}|${tuning.wheelSetup}|${tuning.rigMode}`;
}

export default function App() {
  const simulationMode = useSimConfigStore((s) => s.simulationMode);
  const tuning = useSimConfigStore((s) => s.tuning);
  const trail = useSimConfigStore((s) => s.trail);
  const liveDyno = useSimConfigStore((s) => s.liveDyno);
  const liveDynoRunning = useSimConfigStore((s) => s.liveDynoRunning);

  // Tracks active live worker session structural key; null when no live session is running.
  const activeLiveKeyRef = useRef<string | null>(null);
  // Tracks last dispatched Trail Run inputs so unrelated live state updates never re-trigger precompute.
  const lastTrailJobRef = useRef<{
    readonly tuning: SuspensionTuningParams;
    readonly trail: TrailRunConfig;
  } | null>(null);

  // Mount lifecycle: attach PhysicsWorkerClient listeners & clean up without disposing singleton
  useEffect(() => {
    const client = getPhysicsWorkerClient();

    const unsubRunComplete = client.onRunComplete((msg) => {
      const state = useSimConfigStore.getState();
      if (state.simulationMode === 'trailRun') {
        playbackController.ingestTrailRun({
          slab: msg.slab,
          curves: msg.curves,
          staticSag: msg.staticSag,
          tuning: state.tuning,
        });
      }
      state.setRunResult({
        staticSag: msg.staticSag,
        kpis: msg.kpis,
        computeTime_ms: msg.computeTime_ms,
      });
    });

    // Zero-Commit Rule: NEVER invoke React or Zustand setState inside 60 Hz onLiveTick.
    const unsubLiveTick = client.onLiveTick((msg) => {
      const state = useSimConfigStore.getState();
      if (state.simulationMode === 'trailRun') {
        return;
      }
      playbackController.ingestLiveTick({
        packet: msg.packet,
        curves: msg.curves,
        staticSag: msg.staticSag,
        tuning: state.tuning,
      });
    });

    const unsubError = client.onError((msg) => {
      useSimConfigStore.getState().setWorkerError(msg.message);
    });

    return () => {
      unsubRunComplete();
      unsubLiveTick();
      unsubError();
      activeLiveKeyRef.current = null;
      lastTrailJobRef.current = null;
      client.stopLive();
    };
  }, []);

  // Low-frequency config synchronization: Trail Run precompute vs. Live start/patch/stop
  useEffect(() => {
    const client = getPhysicsWorkerClient();
    playbackController.setMode(simulationMode);

    if (simulationMode === 'trailRun') {
      if (activeLiveKeyRef.current !== null) {
        client.stopLive();
        activeLiveKeyRef.current = null;
      }
      const prevJob = lastTrailJobRef.current;
      if (!prevJob || prevJob.tuning !== tuning || prevJob.trail !== trail) {
        lastTrailJobRef.current = { tuning, trail };
        useSimConfigStore.getState().setIsComputing(true);
        client.requestPrecomputeRun(tuning, trail);
      }
      return;
    }

    lastTrailJobRef.current = null;

    if (simulationMode === 'liveDyno' && !liveDynoRunning) {
      if (activeLiveKeyRef.current !== null) {
        client.stopLive();
        activeLiveKeyRef.current = null;
      }
      return;
    }

    const nextLiveKey = buildLiveStructuralKey(simulationMode, tuning);
    if (activeLiveKeyRef.current !== nextLiveKey) {
      const currentLiveDrop = useSimConfigStore.getState().liveDrop;
      client.startLive(simulationMode, tuning, currentLiveDrop, liveDyno);
      activeLiveKeyRef.current = nextLiveKey;
      return;
    }

    client.patchLiveParams(tuning, liveDyno);
  }, [simulationMode, tuning, trail, liveDyno, liveDynoRunning]);

  const handleTriggerDrop = useCallback((dropHeight_m: number) => {
    getPhysicsWorkerClient().triggerDrop(dropHeight_m);
  }, []);

  return (
    <DashboardLayout
      viewportSlot={<SimViewportCanvas driveClock={true} />}
      onTriggerDrop={handleTriggerDrop}
    />
  );
}
