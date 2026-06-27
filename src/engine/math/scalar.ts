/**
 * Scalar math primitives shared across the engine.
 *
 * All functions are pure and allocation-free so they are safe to call thousands
 * of times per frame inside the hot loop. Kept framework-agnostic (no Three.js)
 * so the core stays portable and unit-testable headlessly.
 */

/** Full turn in radians. */
export const TAU = Math.PI * 2;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/** Constrain `value` to the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Clamp to [0, 1]. */
export function saturate(value: number): number {
  return clamp(value, 0, 1);
}

/** Linear interpolation. `t` is not clamped. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Inverse of {@link lerp}: returns the `t` for which lerp(a,b,t) === value.
 * Returns 0 for a degenerate (zero-length) range to avoid Infinity/NaN.
 */
export function inverseLerp(a: number, b: number, value: number): number {
  return a === b ? 0 : (value - a) / (b - a);
}

/** Remap a value from one range to another. Optionally clamp to the output. */
export function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  clampToOutput = false,
): number {
  const t = inverseLerp(inMin, inMax, value);
  const result = lerp(outMin, outMax, t);
  if (!clampToOutput) return result;
  const lo = Math.min(outMin, outMax);
  const hi = Math.max(outMin, outMax);
  return clamp(result, lo, hi);
}

/** Hermite smoothstep: 0 below edge0, 1 above edge1, eased between. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = saturate(inverseLerp(edge0, edge1, x));
  return t * t * (3 - 2 * t);
}

/** Ken Perlin's smootherstep (zero 1st & 2nd derivatives at the edges). */
export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = saturate(inverseLerp(edge0, edge1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Euclidean modulo: result always has the sign of `m` (unlike `%`). */
export function euclideanMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Triangle wave in [0, length] that bounces back and forth. */
export function pingPong(t: number, length = 1): number {
  const v = euclideanMod(t, length * 2);
  return length - Math.abs(v - length);
}

/** Snap to the nearest multiple of `step` (returns value unchanged if step 0). */
export function snap(value: number, step: number): number {
  return step === 0 ? value : Math.round(value / step) * step;
}

/** Absolute-tolerance equality test for floating point. */
export function approxEqual(a: number, b: number, epsilon = 1e-6): boolean {
  return Math.abs(a - b) <= epsilon;
}

export function degToRad(degrees: number): number {
  return degrees * DEG2RAD;
}

export function radToDeg(radians: number): number {
  return radians * RAD2DEG;
}

/** Shortest signed angular difference (radians) from `a` to `b`, in (-π, π]. */
export function deltaAngle(a: number, b: number): number {
  return euclideanMod(b - a + Math.PI, TAU) - Math.PI;
}
