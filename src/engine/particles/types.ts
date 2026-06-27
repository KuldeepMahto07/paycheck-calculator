/**
 * Particle simulation contracts.
 *
 * Storage is Structure-of-Arrays (separate Float32Arrays for position/velocity/
 * age) rather than an array of objects: it is cache-friendly, GC-free, and can
 * be uploaded straight to a GPU buffer attribute with zero copying/marshalling.
 */

import type { Random } from "../math/random.js";

/** Initial state written by an emitter for one particle. */
export interface ParticleInit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Lifetime in seconds before respawn. */
  life: number;
}

/** A read-only view of one particle, reused across iterations (no allocation). */
export interface ParticleView {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly age: number;
  readonly life: number;
}

/** Accumulates force contributions for the current particle (reused per step). */
export class ForceAccumulator {
  ax = 0;
  ay = 0;
  az = 0;

  reset(): void {
    this.ax = 0;
    this.ay = 0;
    this.az = 0;
  }

  add(x: number, y: number, z: number): void {
    this.ax += x;
    this.ay += y;
    this.az += z;
  }
}

/** A force field contributes acceleration based on a particle's state + time. */
export interface ForceField {
  apply(particle: ParticleView, out: ForceAccumulator, time: number): void;
}

/** Writes initial state for particle `index` into `out` (using the seeded rng). */
export type Initializer = (rng: Random, index: number, out: ParticleInit) => void;
