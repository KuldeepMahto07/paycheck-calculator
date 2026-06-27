/**
 * Core lifecycle & timing contracts for the engine.
 *
 * These are intentionally framework-agnostic (no React, no Three.js) so the
 * core can be unit-tested headlessly and reused across render backends.
 */

/** Anything holding GPU/DOM/listener resources implements this. */
export interface Disposable {
  /** Release all owned resources. Must be idempotent. */
  dispose(): void;
}

/** A full engine system that participates in the lifecycle. */
export interface Lifecycle extends Disposable {
  /** Called once before the first tick. May be async for asset warm-up. */
  init?(): void | Promise<void>;
  /** Called after init; system may begin reacting to ticks. */
  start?(): void;
  /** Pause without tearing down resources. */
  stop?(): void;
}

/**
 * Standardized execution order for tick subscribers. Lower runs earlier.
 * Using a shared enum prevents "magic number" priorities scattered across
 * systems and documents the canonical frame pipeline in one place.
 */
export enum TickPriority {
  Input = 0,
  Simulation = 100,
  Animation = 200,
  Camera = 300,
  Scene = 400,
  Render = 500,
  Post = 600,
  Late = 1000,
}

/** Per-frame timing snapshot passed to variable-step subscribers. */
export interface TickContext {
  /** Seconds since the previous frame, clamped to avoid spikes. */
  readonly delta: number;
  /** Total running seconds since the clock started (sum of clamped deltas). */
  readonly elapsed: number;
  /** Monotonic frame counter. */
  readonly frame: number;
  /** Smoothed frames-per-second estimate. */
  readonly fps: number;
}

/** Timing snapshot passed to fixed-step subscribers (simulation/physics). */
export interface FixedTickContext {
  /** Constant seconds per simulation step. */
  readonly fixedDelta: number;
  /** Total simulated seconds. */
  readonly elapsed: number;
  /** Monotonic fixed-step counter. */
  readonly step: number;
}

/** Variable-step callback. */
export type TickHandler = (ctx: TickContext) => void;

/** Fixed-step callback. */
export type FixedTickHandler = (ctx: FixedTickContext) => void;

/** Returned by all subscribe/on calls; call to remove the subscription. */
export type Unsubscribe = () => void;

/**
 * Abstracts `requestAnimationFrame`/`cancelAnimationFrame` so the loop can be
 * driven deterministically in tests and headless environments.
 */
export interface Scheduler {
  request(callback: (timestampMs: number) => void): number;
  cancel(handle: number): void;
}

/** Abstracts the time source (`performance.now`) for the same reason. */
export type NowFn = () => number;
