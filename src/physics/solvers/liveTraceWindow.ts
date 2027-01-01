/**
 * Rolling window over the latest Live telemetry samples.
 * Pure TypeScript module — zero DOM, React, or Three.js imports.
 *
 * A mirrored ring buffer: every sample is written at `slot` and at `slot + capacity`, so the
 * latest `capacity` samples are always contiguous and in time order without ever being moved.
 * The worker's stepper and the main thread each hold one; only new samples travel between them.
 */

import {
  TELEMETRY_CHANNEL_COUNT,
  TELEMETRY_CHANNEL_NAMES,
  type TelemetrySampleCursor,
  type TelemetrySlab,
} from '../../types/contracts';

/** Samples added since the previous batch. */
export interface LiveTraceBatch {
  /** True when the trace restarted: the receiver must drop what it holds first. */
  readonly reset: boolean;
  /** Channel after channel in TELEMETRY_CHANNEL_NAMES order, tightly packed. */
  readonly samples: Float32Array<ArrayBuffer>;
}

export class LiveTraceWindow {
  private readonly data: Float32Array<ArrayBuffer>;
  /** Samples written since the last reset. */
  private total = 0;
  /** How many of those takeBatch() has already handed out. */
  private taken = 0;

  constructor(
    private readonly capacity: number,
    private readonly sampleRate_Hz: number,
  ) {
    this.data = new Float32Array(TELEMETRY_CHANNEL_COUNT * 2 * capacity);
  }

  /** Valid samples in the window. */
  public get count(): number {
    return Math.min(this.total, this.capacity);
  }

  public reset(): void {
    this.data.fill(0);
    this.total = 0;
    this.taken = 0;
  }

  public push(sample: Readonly<TelemetrySampleCursor>): void {
    const slot = this.total % this.capacity;
    for (let c = 0; c < TELEMETRY_CHANNEL_COUNT; c++) {
      this.write(c, slot, sample[TELEMETRY_CHANNEL_NAMES[c]!]);
    }
    this.total += 1;
  }

  /** Copy out the samples pushed since the previous call. */
  public takeBatch(): LiveTraceBatch {
    const reset = this.taken === 0;
    const n = Math.min(this.total - this.taken, this.capacity);
    const samples = new Float32Array(TELEMETRY_CHANNEL_COUNT * n);
    const first = (this.total - n) % this.capacity;
    for (let c = 0; c < TELEMETRY_CHANNEL_COUNT; c++) {
      const from = this.channelStart(c) + first;
      for (let i = 0; i < n; i++) {
        samples[c * n + i] = this.data[from + i]!;
      }
    }
    this.taken = this.total;
    return { reset, samples };
  }

  /** Apply a batch taken from another window of the same capacity. */
  public applyBatch(batch: LiveTraceBatch): void {
    if (batch.reset) {
      this.reset();
    }
    const n = batch.samples.length / TELEMETRY_CHANNEL_COUNT;
    for (let c = 0; c < TELEMETRY_CHANNEL_COUNT; c++) {
      for (let i = 0; i < n; i++) {
        this.write(c, (this.total + i) % this.capacity, batch.samples[c * n + i]!);
      }
    }
    this.total += n;
  }

  /**
   * View of the window, oldest sample first; entries past `count` are zero. It aliases the ring, so
   * it is valid only until the next push or batch.
   */
  public viewSlab(): TelemetrySlab {
    const start = this.total > this.capacity ? this.total % this.capacity : 0;
    const view = (c: number) => {
      const from = this.channelStart(c) + start;
      return this.data.subarray(from, from + this.capacity);
    };
    return {
      buffer: this.data.buffer,
      sampleCount: this.capacity,
      sampleRate_Hz: this.sampleRate_Hz,
      duration_s: this.capacity / this.sampleRate_Hz,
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

  private channelStart(channel: number): number {
    return channel * 2 * this.capacity;
  }

  private write(channel: number, slot: number, value: number): void {
    const i = this.channelStart(channel) + slot;
    this.data[i] = value;
    this.data[i + this.capacity] = value;
  }
}
