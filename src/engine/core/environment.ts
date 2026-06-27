/**
 * Environment adapters. Centralizes all access to ambient browser globals
 * (`performance`, `requestAnimationFrame`) behind injectable factories so the
 * rest of the core never touches globals directly. This keeps the core:
 *   - SSR-safe (no global access at import time),
 *   - testable (callers can inject deterministic fakes),
 *   - portable (Node, Bun, Worker, browser).
 */

import type { NowFn, Scheduler } from "./types.js";

/**
 * High-resolution time source. Prefers `performance.now()` (monotonic), falls
 * back to `Date.now()` where unavailable (older Workers, some test runtimes).
 */
export function createNow(): NowFn {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return () => performance.now();
  }
  return () => Date.now();
}

/**
 * RAF-backed scheduler for browsers. Falls back to a `setTimeout` pump at ~60Hz
 * in non-DOM environments so the engine can still run headless (e.g. SSR warmup
 * or tests that opt into wall-clock timing).
 */
export function createAnimationFrameScheduler(): Scheduler {
  if (typeof requestAnimationFrame === "function" && typeof cancelAnimationFrame === "function") {
    return {
      request: (cb) => requestAnimationFrame(cb),
      cancel: (handle) => cancelAnimationFrame(handle),
    };
  }

  const FRAME_MS = 1000 / 60;
  const now = createNow();
  return {
    request: (cb) => setTimeout(() => cb(now()), FRAME_MS) as unknown as number,
    cancel: (handle) => clearTimeout(handle as unknown as ReturnType<typeof setTimeout>),
  };
}

/** True when running in a browser-like environment with a DOM. */
export function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}
