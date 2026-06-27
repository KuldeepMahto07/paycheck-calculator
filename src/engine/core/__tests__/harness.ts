/**
 * Deterministic test harness: a controllable clock + scheduler.
 *
 * `ManualClock` lets a test advance virtual time in exact millisecond amounts.
 * `ManualScheduler` queues RAF callbacks so a test can fire frames explicitly,
 * making every assertion about deltas, fixed steps, and counts fully reliable.
 */

import type { NowFn, Scheduler } from "../types.js";

export class ManualClock {
  private ms: number;
  constructor(startMs = 0) {
    this.ms = startMs;
  }
  /** Injectable time source. */
  readonly now: NowFn = () => this.ms;
  /** Advance virtual time. */
  advance(deltaMs: number): void {
    this.ms += deltaMs;
  }
  get value(): number {
    return this.ms;
  }
}

export class ManualScheduler implements Scheduler {
  private queue = new Map<number, (t: number) => void>();
  private handle = 1;
  constructor(private readonly clock: ManualClock) {}

  request(callback: (timestampMs: number) => void): number {
    const id = this.handle++;
    this.queue.set(id, callback);
    return id;
  }

  cancel(handle: number): void {
    this.queue.delete(handle);
  }

  /** Fire exactly one queued frame (FIFO). Returns false if queue was empty. */
  flushOne(): boolean {
    const next = this.queue.entries().next();
    if (next.done) return false;
    const [id, cb] = next.value;
    this.queue.delete(id);
    cb(this.clock.value);
    return true;
  }

  /**
   * Simulate `frames` display frames, each advancing virtual time by `frameMs`.
   * Advances time BEFORE firing so the ticker observes a non-zero delta.
   */
  run(frames: number, frameMs: number): void {
    for (let i = 0; i < frames; i++) {
      this.clock.advance(frameMs);
      if (!this.flushOne()) break;
    }
  }

  get pending(): number {
    return this.queue.size;
  }
}
