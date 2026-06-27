/**
 * Tween: a single scalar interpolation over time with easing, delay, and
 * callbacks. The atomic unit the Timeline composes.
 *
 * Design: the authoritative state is absolute local time (`setTime`), with
 * `update(dt)` defined in terms of it. This makes the tween fully seekable
 * (scrubbing, reversing, jumping) instead of only forward-integrable — a
 * requirement for a Timeline that supports `seek()`.
 */

import { resolveEasing, type EasingFn, type EasingName } from "../math/easing.js";
import { clamp, lerp } from "../math/scalar.js";

export interface TweenOptions {
  readonly from: number;
  readonly to: number;
  /** Duration in seconds (>= 0). Zero duration snaps instantly. */
  readonly duration: number;
  /** Delay before the tween starts, in seconds. Default 0. */
  readonly delay?: number;
  readonly easing?: EasingName | EasingFn;
  readonly onUpdate?: (value: number, progress: number) => void;
  readonly onComplete?: () => void;
}

export class Tween {
  readonly from: number;
  readonly to: number;
  readonly duration: number;
  readonly delay: number;

  private readonly easing: EasingFn;
  private readonly onUpdate: ((value: number, progress: number) => void) | undefined;
  private readonly onComplete: (() => void) | undefined;

  private elapsed = 0;
  private completed = false;

  constructor(options: TweenOptions) {
    this.from = options.from;
    this.to = options.to;
    this.duration = Math.max(0, options.duration);
    this.delay = Math.max(0, options.delay ?? 0);
    this.easing = resolveEasing(options.easing ?? "easeOutCubic");
    this.onUpdate = options.onUpdate;
    this.onComplete = options.onComplete;
  }

  /** Total time including delay. */
  get totalDuration(): number {
    return this.delay + this.duration;
  }

  /** Eased progress in [0,1] for the current time. */
  get progress(): number {
    if (this.duration === 0) return this.elapsed >= this.delay ? 1 : 0;
    return clamp((this.elapsed - this.delay) / this.duration, 0, 1);
  }

  /** Current interpolated value. */
  get value(): number {
    return lerp(this.from, this.to, this.easing(this.progress));
  }

  get isComplete(): boolean {
    return this.completed;
  }

  /** Set absolute local time and fire callbacks appropriately. Returns value. */
  setTime(time: number): number {
    // Clamp stored time for progress math, but gate callbacks on the RAW time so
    // a tween scheduled in the future (negative local time, e.g. later in a
    // Timeline) does not fire onUpdate before it actually starts.
    this.elapsed = Math.max(0, time);
    const value = this.value;

    if (time >= this.delay) {
      this.onUpdate?.(value, this.progress);
    }

    if (time >= this.totalDuration) {
      if (!this.completed) {
        this.completed = true;
        this.onComplete?.();
      }
    } else {
      // Seeking back before the end re-arms completion (supports reverse/scrub).
      this.completed = false;
    }

    return value;
  }

  /** Advance by `dt` seconds. */
  update(dt: number): number {
    return this.setTime(this.elapsed + dt);
  }

  /** Restart from zero. */
  reset(): void {
    this.elapsed = 0;
    this.completed = false;
  }
}
