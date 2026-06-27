/**
 * Particle simulation public surface (Module 10 — framework-agnostic core).
 * The GPU upload/render path is provided by `*.three.ts` adapters.
 */

export { ParticleSystem } from "./ParticleSystem.js";
export type { ParticleSystemOptions } from "./ParticleSystem.js";
export { ForceAccumulator } from "./types.js";
export type { ParticleInit, ParticleView, ForceField, Initializer } from "./types.js";
export { constantForce, drag, attractor, swirlY, flowField } from "./forces.js";
