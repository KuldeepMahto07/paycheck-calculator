/**
 * Timeline: composes Tweens onto a shared, seekable time axis (sequential or
 * overlapping). This is the choreography primitive behind intros and route
 * transitions — the kind of overlapping, eased motion the reference site uses.
 *
 * It binds to the engine's single Ticker (call `update(dt)` once per frame)
 * rather than spawning its own RAF, keeping all motion on one clock.
 */

import { clamp } from "../math/scalar.js";
import { Tween } from "./Tween.js";

interface Entry {
  readonly tween: Tween;
  readonly offset: number;
}

export interface TimelineOptions {
  /** Loop back to 0 when the end is reached. Default false. */
  readonly loop?: boolean;
  readonly onComplete?: () => void;
}

export class Timeline {
  private readonly entries: Entry[] = [];
  private readonly loop: boolean;
  private readonly onComplete: (() => void) | undefined;

  private time = 0;
  private totalDuration = 0;
  private playing = false;

  constructor(options: TimelineOptions = {}) {
    this.loop = options.loop ?? false;
    this.onComplete = options.onComplete;
  }

  get duration(): number {
    return this.totalDuration;
  }

  get currentTime(): number {
    return this.time;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /**
   * Add a tween at an absolute `offset` (seconds). Defaults to appending after
   * the current end, producing a sequence. Pass `0` (or any value) to overlap.
   */
  add(tween: Tween, offset: number = this.totalDuration): this {
    this.entries.push({ tween, offset });
    this.totalDuration = Math.max(this.totalDuration, offset + tween.totalDuration);
    return this;
  }

  play(): this {
    this.playing = true;
    return this;
  }

  pause(): this {
    this.playing = false;
    return this;
  }

  /** Jump to an absolute time and apply all tweens (does not change play state). */
  seek(time: number): this {
    this.time = clamp(time, 0, this.totalDuration);
    this.apply();
    return this;
  }

  /** Reset to the start and apply. */
  restart(): this {
    this.time = 0;
    for (const entry of this.entries) entry.tween.reset();
    this.apply();
    this.playing = true;
    return this;
  }

  /** Advance by `dt` seconds when playing. */
  update(dt: number): void {
    if (!this.playing || this.totalDuration === 0) return;

    this.time += dt;

    if (this.time >= this.totalDuration) {
      if (this.loop) {
        // Preserve overshoot for seamless looping.
        this.time %= this.totalDuration;
        for (const entry of this.entries) entry.tween.reset();
        this.apply();
      } else {
        this.time = this.totalDuration;
        this.apply();
        this.playing = false;
        this.onComplete?.();
      }
      return;
    }

    this.apply();
  }

  /** Drive every tween to the local time corresponding to the timeline head. */
  private apply(): void {
    for (const entry of this.entries) {
      entry.tween.setTime(this.time - entry.offset);
    }
  }
}
