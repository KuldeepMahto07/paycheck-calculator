/**
 * ScrollSignal: smooths discrete scroll events into a continuous, frame-rate-
 * independent signal (eased position, normalized progress, velocity, direction)
 * that scenes and shaders can read every frame.
 *
 * Like PointerSignal, it never touches the DOM — a Lenis/native binding calls
 * `setRaw`, and this integrates over `dt`. That keeps the scroll-driven motion
 * deterministic and unit-testable.
 */

import { damp } from "../math/damp.js";
import { clamp } from "../math/scalar.js";

export interface ScrollSignalOptions {
  /** Damping rate; higher = tighter follow. Default 8. */
  readonly smoothing?: number;
}

export class ScrollSignal {
  private readonly lambda: number;

  private rawPos = 0;
  private smoothPos = 0;
  private prevPos = 0;
  private vel = 0;
  private maxScroll = 1;

  constructor(options: ScrollSignalOptions = {}) {
    this.lambda = options.smoothing ?? 8;
  }

  /** Feed the current scroll offset (px) and the maximum scrollable distance. */
  setRaw(scrollY: number, maxScroll: number): void {
    this.maxScroll = Math.max(1, maxScroll);
    this.rawPos = clamp(scrollY, 0, this.maxScroll);
  }

  /** Advance smoothing by `dt` seconds. */
  update(dt: number): void {
    this.smoothPos = damp(this.smoothPos, this.rawPos, this.lambda, dt);
    if (dt > 0) this.vel = (this.smoothPos - this.prevPos) / dt;
    this.prevPos = this.smoothPos;
  }

  /** Smoothed scroll offset in px. */
  get position(): number {
    return this.smoothPos;
  }

  /** Raw (unsmoothed) target offset in px. */
  get raw(): number {
    return this.rawPos;
  }

  /** Normalized smoothed progress in [0,1]. */
  get progress(): number {
    return clamp(this.smoothPos / this.maxScroll, 0, 1);
  }

  /** Smoothed velocity in px/second. */
  get velocity(): number {
    return this.vel;
  }

  /** -1 (up), 1 (down), or 0 (effectively still). */
  get direction(): -1 | 0 | 1 {
    if (this.vel > 1) return 1;
    if (this.vel < -1) return -1;
    return 0;
  }
}
