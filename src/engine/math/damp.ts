/**
 * Frame-rate-independent damping.
 *
 * Naive `current = lerp(current, target, 0.1)` is the most common motion bug in
 * WebGL apps: its speed depends on frame rate, so a 144Hz monitor eases ~2.4x
 * faster than 60Hz. These helpers use exponential decay parameterized by a rate
 * `lambda`, integrated against real `dt`, so motion looks identical everywhere.
 *
 * Reference behavior: after time `t`, the remaining distance to target is
 * multiplied by `exp(-lambda * t)`. Higher lambda = snappier.
 */

import { lerp } from "./scalar.js";

/** Exponential-decay fraction for a given rate and timestep, in [0, 1]. */
export function decayFactor(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}

/** Frame-rate-independent ease of `current` toward `target`. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, decayFactor(lambda, dt));
}

/**
 * Like {@link damp} but for angles (radians): always takes the shortest path
 * around the circle so easing from 350° to 10° goes +20°, not -340°.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const TAU = Math.PI * 2;
  const delta = ((target - current + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return current + delta * decayFactor(lambda, dt);
}
