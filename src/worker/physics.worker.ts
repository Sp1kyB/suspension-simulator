/**
 * Dedicated ES-Module Physics Web Worker (M3-01)
 * Runs deterministic Trail Run pre-computation (1000/4000 Hz adaptive RK4) and
 * 60 Hz real-time Live Dyno / Drop streaming completely off the main UI thread.
 *
 * Source of Truth: implementation_plan.md §1.2, §3.2
 */

import type { WorkerResponse } from '../types/contracts';
import { type PhysicsRequest, PhysicsRequestHandler } from './requestHandler';

interface WorkerScopeMinimal {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  onmessage: ((ev: MessageEvent<PhysicsRequest>) => void) | null;
}

const workerScope = globalThis as unknown as WorkerScopeMinimal;

const handler = new PhysicsRequestHandler((response, transfer) => {
  workerScope.postMessage(response, transfer);
});

workerScope.onmessage = (ev) => handler.handle(ev.data);
