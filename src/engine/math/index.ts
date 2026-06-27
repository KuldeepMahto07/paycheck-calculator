/**
 * Math/Util public surface (Module 2a).
 * Pure, allocation-free numeric primitives used across every engine system.
 */

export * from "./scalar.js";
export * from "./easing.js";
export * from "./damp.js";
export { Spring, DEFAULT_SPRING } from "./spring.js";
export type { SpringConfig } from "./spring.js";
export { Random, mulberry32, xmur3 } from "./random.js";
export { Vec3 } from "./vec3.js";
export type { Vec3Like } from "./vec3.js";
