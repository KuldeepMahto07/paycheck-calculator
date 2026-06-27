/**
 * Clock: converts a monotonic time source into per-frame delta/elapsed values.
 *
 * Design decisions:
 *  - Delta is clamped to `maxDelta`. A backgrounded tab or GC pause can produce
 *    a multi-second gap; feeding that raw into integrators causes the classic
 *    "spiral of death" / objects teleporting. Clamping keeps simulation stable.
 *  - `elapsed` accumulates the *clamped* delta (not wall-clock) so time-based
 *    animation stays consistent with what the simulation actually saw.
 *  - The time source is injected, making the clock fully deterministic in tests.
 */

import { createNow } from "./environment.js";
import type { NowFn } from "./types.js";

export interface ClockOptions {
  /** Injectable time source in milliseconds. Defaults to performance.now. */
  readonly now?: NowFn;
  /** Maximum allowed delta in seconds. Default ~1/15s (66.6ms). */
  readonly maxDelta?: number;
}

export interface ClockSample {
  readonly delta: number;
  readonly elapsed: number;
  readonly frame: number;
}

/** Default clamp: never report more than 1/15s of progress in a single tick. */
const DEFAULT_MAX_DELTA = 1 / 15;

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export class Clock {
  private readonly now: NowFn;
  private readonly maxDelta: number;

  private lastMs = 0;
  private running = false;
  private elapsedSeconds = 0;
  private deltaSeconds = 0;
  private frameCount = 0;

  constructor(options: ClockOptions = {}) {
    this.now = options.now ?? createNow();
    this.maxDelta = options.maxDelta ?? DEFAULT_MAX_DELTA;
  }

  /** Begin (or restart) timing from the current instant. */
  start(): void {
    this.lastMs = this.now();
    this.deltaSeconds = 0;
    this.running = true;
  }

  /** Freeze the clock; the next `tick()` after `start()` resumes cleanly. */
  stop(): void {
    this.running = false;
  }

  /** Zero all counters and re-anchor to the current instant. */
  reset(): void {
    this.elapsedSeconds = 0;
    this.deltaSeconds = 0;
    this.frameCount = 0;
    this.lastMs = this.now();
  }

  /**
   * Advance the clock by the real time elapsed since the previous call.
   * Auto-starts on first use so callers cannot forget to `start()`.
   */
  tick(): ClockSample {
    if (!this.running) this.start();

    const current = this.now();
    const rawSeconds = (current - this.lastMs) / 1000;
    this.lastMs = current;

    // Guard against negative deltas (clock adjustments) and runaway gaps.
    const delta = clamp(rawSeconds, 0, this.maxDelta);

    this.deltaSeconds = delta;
    this.elapsedSeconds += delta;
    this.frameCount += 1;

    return this.sample;
  }

  get sample(): ClockSample {
    return { delta: this.deltaSeconds, elapsed: this.elapsedSeconds, frame: this.frameCount };
  }

  get delta(): number {
    return this.deltaSeconds;
  }

  get elapsed(): number {
    return this.elapsedSeconds;
  }

  get frame(): number {
    return this.frameCount;
  }

  get isRunning(): boolean {
    return this.running;
  }
}
