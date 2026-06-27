/**
 * ParticleSystem: a deterministic, allocation-free CPU particle integrator.
 *
 * - SoA Float32Array storage (position/velocity/age/life) ready for direct GPU
 *   upload (the renderer adapter points a BufferAttribute at `positions`).
 * - Semi-implicit Euler, sub-stepped to a max step for stability under frame
 *   spikes (same rationale as the Spring in Module 2).
 * - Seeded RNG drives emission AND respawn, so a given seed + dt sequence is
 *   perfectly reproducible — essential for testing and shareable "looks".
 * - Zero per-frame allocation: a single ParticleView/accumulator/init struct
 *   are reused across all particles and steps.
 */

import { Random } from "../math/random.js";
import { ForceAccumulator, type ForceField, type Initializer, type ParticleInit, type ParticleView } from "./types.js";

export interface ParticleSystemOptions {
  readonly count: number;
  readonly initializer: Initializer;
  readonly seed?: number | string;
  readonly forces?: ForceField[];
  /** Max integration sub-step (seconds). Default 1/60. */
  readonly maxSubStep?: number;
  /** Start particles at random ages in [0,life) so they don't all die at once. */
  readonly staggerAges?: boolean;
}

/** Mutable backing for the reused ParticleView (internal). */
class MutableView implements ParticleView {
  index = 0;
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  age = 0;
  life = 1;
}

export class ParticleSystem {
  readonly count: number;
  readonly positions: Float32Array;
  readonly velocities: Float32Array;
  readonly ages: Float32Array;
  readonly lifetimes: Float32Array;

  private readonly forces: ForceField[];
  private readonly initializer: Initializer;
  private readonly rng: Random;
  private readonly maxSubStep: number;

  // Reused scratch (no per-frame allocation).
  private readonly view = new MutableView();
  private readonly acc = new ForceAccumulator();
  private readonly initOut: ParticleInit = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1 };

  private elapsed = 0;

  constructor(options: ParticleSystemOptions) {
    this.count = Math.max(0, Math.floor(options.count));
    this.positions = new Float32Array(this.count * 3);
    this.velocities = new Float32Array(this.count * 3);
    this.ages = new Float32Array(this.count);
    this.lifetimes = new Float32Array(this.count);

    this.forces = options.forces ? [...options.forces] : [];
    this.initializer = options.initializer;
    this.rng = new Random(options.seed ?? 1);
    this.maxSubStep = options.maxSubStep ?? 1 / 60;

    const stagger = options.staggerAges ?? true;
    for (let i = 0; i < this.count; i++) {
      this.spawn(i);
      if (stagger) this.ages[i] = this.rng.float() * this.lifetimes[i]!;
    }
  }

  addForce(force: ForceField): this {
    this.forces.push(force);
    return this;
  }

  /** Number of particles currently alive (age < life). */
  get aliveCount(): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) if (this.ages[i]! < this.lifetimes[i]!) n += 1;
    return n;
  }

  /** Advance the simulation by `dt` seconds (sub-stepped for stability). */
  update(dt: number): void {
    if (dt <= 0 || this.count === 0) return;
    let remaining = dt;
    while (remaining > 0) {
      const step = remaining > this.maxSubStep ? this.maxSubStep : remaining;
      this.integrate(step);
      this.elapsed += step;
      remaining -= step;
    }
  }

  /** Re-seed-equivalent reset: re-emit every particle from the initializer. */
  reset(): void {
    this.elapsed = 0;
    for (let i = 0; i < this.count; i++) this.spawn(i);
  }

  private integrate(step: number): void {
    const { positions: pos, velocities: vel, ages, lifetimes, forces, view, acc } = this;

    for (let i = 0; i < this.count; i++) {
      const p = i * 3;
      const px = pos[p]!;
      const py = pos[p + 1]!;
      const pz = pos[p + 2]!;
      let vx = vel[p]!;
      let vy = vel[p + 1]!;
      let vz = vel[p + 2]!;

      // Populate the reused view for force evaluation.
      view.index = i;
      view.x = px;
      view.y = py;
      view.z = pz;
      view.vx = vx;
      view.vy = vy;
      view.vz = vz;
      view.age = ages[i]!;
      view.life = lifetimes[i]!;

      acc.reset();
      for (let f = 0; f < forces.length; f++) forces[f]!.apply(view, acc, this.elapsed);

      // Semi-implicit Euler: integrate velocity first, then position.
      vx += acc.ax * step;
      vy += acc.ay * step;
      vz += acc.az * step;

      vel[p] = vx;
      vel[p + 1] = vy;
      vel[p + 2] = vz;
      pos[p] = px + vx * step;
      pos[p + 1] = py + vy * step;
      pos[p + 2] = pz + vz * step;

      const nextAge = ages[i]! + step;
      if (nextAge >= lifetimes[i]!) {
        this.spawn(i); // respawn (resets age to 0)
      } else {
        ages[i] = nextAge;
      }
    }
  }

  private spawn(i: number): void {
    const out = this.initOut;
    out.x = 0;
    out.y = 0;
    out.z = 0;
    out.vx = 0;
    out.vy = 0;
    out.vz = 0;
    out.life = 1;
    this.initializer(this.rng, i, out);

    const p = i * 3;
    this.positions[p] = out.x;
    this.positions[p + 1] = out.y;
    this.positions[p + 2] = out.z;
    this.velocities[p] = out.vx;
    this.velocities[p + 1] = out.vy;
    this.velocities[p + 2] = out.vz;
    this.lifetimes[i] = out.life > 0 ? out.life : 1;
    this.ages[i] = 0;
  }
}
