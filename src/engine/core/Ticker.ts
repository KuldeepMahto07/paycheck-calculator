/**
 * Ticker: the single authoritative real-time loop for the entire engine.
 *
 * Responsibilities:
 *  - Own exactly one RAF subscription. Every system subscribes here instead of
 *    calling requestAnimationFrame itself. This eliminates clock drift, makes
 *    frame order deterministic, and gives us one place to profile.
 *  - Separate FIXED-step updates (deterministic simulation/physics) from
 *    VARIABLE-step updates (rendering, interpolation). This is the canonical
 *    "fix your timestep" pattern: simulation advances in constant increments
 *    via an accumulator, while rendering runs once per frame with the real
 *    delta. It keeps physics stable regardless of frame rate.
 *  - Run subscribers in an explicit, documented priority order
 *    (input -> simulation -> camera -> render -> post), decoupling systems.
 *
 * Testability: both the time source and the frame scheduler are injected, so a
 * test can drive frames by hand and assert exact tick counts/deltas.
 */

import { Clock } from "./Clock.js";
import { createAnimationFrameScheduler, createNow } from "./environment.js";
import type {
  FixedTickContext,
  FixedTickHandler,
  NowFn,
  Scheduler,
  TickContext,
  TickHandler,
  Unsubscribe,
} from "./types.js";
import { TickPriority } from "./types.js";

export interface TickerOptions {
  readonly scheduler?: Scheduler;
  readonly now?: NowFn;
  /** Max delta clamp (seconds) forwarded to the internal Clock. */
  readonly maxDelta?: number;
  /** Simulation rate in Hz for fixed-step updates. Default 60. */
  readonly fixedHz?: number;
  /**
   * Upper bound on fixed sub-steps per frame. Prevents the spiral of death:
   * if a frame is very long, we cap catch-up steps and drop the remainder.
   */
  readonly maxSubSteps?: number;
  /** FPS smoothing factor in [0,1]; higher = snappier. Default 0.1. */
  readonly fpsSmoothing?: number;
}

interface Subscription<H> {
  readonly handler: H;
  readonly priority: number;
  readonly id: number;
}

const DEFAULT_FIXED_HZ = 60;
const DEFAULT_MAX_SUBSTEPS = 5;
const DEFAULT_FPS_SMOOTHING = 0.1;

/**
 * Tolerance (seconds) for the fixed-step accumulator comparison. IEEE-754 means
 * summing N deltas of 1/60s lands a few nanoseconds short of N/60s, which would
 * otherwise drop one step whenever the sim rate matches the display rate (the
 * single most common case). 1µs is far below any meaningful timing while fully
 * absorbing this rounding. We still subtract a full `fixedDelta` per step, so
 * this cannot cause runaway extra steps.
 */
const FIXED_STEP_EPSILON = 1e-6;

export class Ticker {
  private readonly scheduler: Scheduler;
  private readonly clock: Clock;
  private readonly fixedDelta: number;
  private readonly maxSubSteps: number;
  private readonly fpsSmoothing: number;

  private readonly variableSubs: Array<Subscription<TickHandler>> = [];
  private readonly lateSubs: Array<Subscription<TickHandler>> = [];
  private readonly fixedSubs: Array<Subscription<FixedTickHandler>> = [];

  private rafHandle: number | null = null;
  private running = false;
  private nextId = 1;

  private accumulator = 0;
  private fixedStep = 0;
  private fixedElapsed = 0;
  private smoothedFps = 0;

  private readonly loop = (_timestampMs: number): void => {
    // We ignore the RAF timestamp and use the Clock so behavior is identical
    // across schedulers (RAF passes DOMHighResTimeStamp; our fallback passes
    // now()). The Clock is the single source of timing truth.
    this.advance();
    if (this.running) {
      this.rafHandle = this.scheduler.request(this.loop);
    }
  };

  constructor(options: TickerOptions = {}) {
    this.scheduler = options.scheduler ?? createAnimationFrameScheduler();
    const now = options.now ?? createNow();
    this.clock = new Clock({ now, ...(options.maxDelta !== undefined ? { maxDelta: options.maxDelta } : {}) });
    this.fixedDelta = 1 / (options.fixedHz ?? DEFAULT_FIXED_HZ);
    this.maxSubSteps = options.maxSubSteps ?? DEFAULT_MAX_SUBSTEPS;
    this.fpsSmoothing = options.fpsSmoothing ?? DEFAULT_FPS_SMOOTHING;
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Begin the loop. Idempotent. */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.rafHandle = this.scheduler.request(this.loop);
  }

  /** Halt the loop and cancel any pending frame. Idempotent. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.clock.stop();
    if (this.rafHandle !== null) {
      this.scheduler.cancel(this.rafHandle);
      this.rafHandle = null;
    }
  }

  /**
   * Subscribe to the variable-step (per-frame) phase. Use for rendering,
   * camera damping, and anything that should run once per displayed frame.
   * Lower `priority` runs earlier.
   */
  onTick(handler: TickHandler, priority: number = TickPriority.Scene): Unsubscribe {
    return this.insert(this.variableSubs, handler, priority);
  }

  /**
   * Subscribe to the LATE variable-step phase, which always runs after every
   * `onTick`. Use for post-processing / readbacks that must see the final scene.
   */
  onLateTick(handler: TickHandler, priority: number = TickPriority.Post): Unsubscribe {
    return this.insert(this.lateSubs, handler, priority);
  }

  /**
   * Subscribe to the fixed-step phase. Use for deterministic simulation/physics.
   * May be invoked zero or multiple times per frame depending on frame timing.
   */
  onFixedTick(handler: FixedTickHandler, priority: number = TickPriority.Simulation): Unsubscribe {
    return this.insert(this.fixedSubs, handler, priority);
  }

  /** Advance exactly one frame. Public so tests/headless callers can step. */
  advance(): void {
    const { delta, elapsed, frame } = this.clock.tick();

    // Smoothed FPS via exponential moving average (avoids jittery readouts).
    const instantaneousFps = delta > 0 ? 1 / delta : 0;
    this.smoothedFps =
      this.smoothedFps === 0
        ? instantaneousFps
        : this.smoothedFps + (instantaneousFps - this.smoothedFps) * this.fpsSmoothing;

    // --- Fixed-step phase: consume the accumulator in constant increments. ---
    this.accumulator += delta;
    let subSteps = 0;
    while (this.accumulator >= this.fixedDelta - FIXED_STEP_EPSILON && subSteps < this.maxSubSteps) {
      this.fixedElapsed += this.fixedDelta;
      this.fixedStep += 1;
      const fixedCtx: FixedTickContext = {
        fixedDelta: this.fixedDelta,
        elapsed: this.fixedElapsed,
        step: this.fixedStep,
      };
      this.dispatch(this.fixedSubs, fixedCtx);
      this.accumulator -= this.fixedDelta;
      subSteps += 1;
    }
    // Spiral-of-death guard: if we hit the cap, discard leftover backlog so we
    // don't perpetually try (and fail) to catch up on slow devices.
    if (subSteps === this.maxSubSteps && this.accumulator > this.fixedDelta) {
      this.accumulator = 0;
    }

    // --- Variable-step phase: once per frame, in priority order. ---
    const ctx: TickContext = { delta, elapsed, frame, fps: this.smoothedFps };
    this.dispatch(this.variableSubs, ctx);
    this.dispatch(this.lateSubs, ctx);
  }

  /** Remove all subscribers. Does not stop the loop. */
  clear(): void {
    this.variableSubs.length = 0;
    this.lateSubs.length = 0;
    this.fixedSubs.length = 0;
  }

  /** Current smoothed FPS estimate. */
  get fps(): number {
    return this.smoothedFps;
  }

  // --- internals ---

  private insert<H>(list: Array<Subscription<H>>, handler: H, priority: number): Unsubscribe {
    const id = this.nextId++;
    const sub: Subscription<H> = { handler, priority, id };

    // Insert keeping the array sorted by ascending priority (stable for equal
    // priorities via insertion-point-after-equals). Subscriptions are far less
    // frequent than dispatches, so we pay sort cost here, not in the hot loop.
    let index = list.length;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item !== undefined && item.priority > priority) {
        index = i;
        break;
      }
    }
    list.splice(index, 0, sub);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const at = list.findIndex((s) => s.id === id);
      if (at !== -1) list.splice(at, 1);
    };
  }

  private dispatch<H extends (ctx: C) => void, C>(list: Array<Subscription<H>>, ctx: C): void {
    // Iterate a snapshot length but index live array; handlers unsubscribing
    // themselves is tolerated because removal is O(n) and rare.
    for (let i = 0; i < list.length; i++) {
      const sub = list[i];
      if (sub === undefined) continue;
      try {
        sub.handler(ctx);
      } catch (error) {
        // One bad system must never freeze the loop.
        // eslint-disable-next-line no-console
        console.error("[Ticker] subscriber threw:", error);
      }
    }
  }
}
