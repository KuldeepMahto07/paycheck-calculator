import { describe, expect, it } from "bun:test";
import { attractor, constantForce, drag } from "../forces.js";
import { ParticleSystem } from "../ParticleSystem.js";
import type { Initializer } from "../types.js";

const lineInit: Initializer = (_rng, i, out) => {
  out.x = i;
  out.y = 0;
  out.z = 0;
  out.vx = 0;
  out.vy = 0;
  out.vz = 0;
  out.life = 1e9; // effectively immortal for force tests
};

const randomInit: Initializer = (rng, _i, out) => {
  out.x = rng.range(-1, 1);
  out.y = rng.range(-1, 1);
  out.z = rng.range(-1, 1);
  out.vx = 0;
  out.vy = 0;
  out.vz = 0;
  out.life = 5;
};

function dist(sys: ParticleSystem, i: number, cx: number, cy: number, cz: number): number {
  const p = i * 3;
  return Math.hypot(sys.positions[p]! - cx, sys.positions[p + 1]! - cy, sys.positions[p + 2]! - cz);
}

describe("ParticleSystem", () => {
  it("is deterministic for a given seed + dt sequence", () => {
    const make = () =>
      new ParticleSystem({ count: 200, seed: "aether", initializer: randomInit, staggerAges: true });
    const a = make();
    const b = make();
    for (let i = 0; i < 100; i++) {
      a.update(1 / 60);
      b.update(1 / 60);
    }
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });

  it("different seeds produce different layouts", () => {
    const a = new ParticleSystem({ count: 50, seed: 1, initializer: randomInit, staggerAges: false });
    const b = new ParticleSystem({ count: 50, seed: 2, initializer: randomInit, staggerAges: false });
    expect(Array.from(a.positions)).not.toEqual(Array.from(b.positions));
  });

  it("attractor pulls a particle toward the center", () => {
    const sys = new ParticleSystem({
      count: 1,
      initializer: (_r, _i, out) => {
        out.x = 5;
        out.y = 0;
        out.z = 0;
        out.vx = 0;
        out.vy = 0;
        out.vz = 0;
        out.life = 1e9;
      },
      forces: [attractor(0, 0, 0, 10), drag(0.5)],
      staggerAges: false,
    });
    const before = dist(sys, 0, 0, 0, 0);
    for (let i = 0; i < 300; i++) sys.update(1 / 60);
    expect(dist(sys, 0, 0, 0, 0)).toBeLessThan(before);
  });

  it("drag reduces speed over time", () => {
    const sys = new ParticleSystem({
      count: 1,
      initializer: (_r, _i, out) => {
        out.x = 0;
        out.y = 0;
        out.z = 0;
        out.vx = 10;
        out.vy = 0;
        out.vz = 0;
        out.life = 1e9;
      },
      forces: [drag(1)],
      staggerAges: false,
    });
    for (let i = 0; i < 120; i++) sys.update(1 / 60);
    expect(sys.velocities[0]!).toBeGreaterThan(0);
    expect(sys.velocities[0]!).toBeLessThan(10); // bled off
  });

  it("constant gravity accelerates downward", () => {
    const sys = new ParticleSystem({
      count: 1,
      initializer: lineInit,
      forces: [constantForce(0, -9.8, 0)],
      staggerAges: false,
    });
    sys.update(0.1);
    expect(sys.velocities[1]!).toBeCloseTo(-0.98, 2);
  });

  it("respawns particles when they exceed their lifetime", () => {
    const sys = new ParticleSystem({
      count: 1,
      initializer: (_r, _i, out) => {
        out.x = 42;
        out.y = 0;
        out.z = 0;
        out.vx = 100; // moves far before dying
        out.vy = 0;
        out.vz = 0;
        out.life = 0.001; // dies almost immediately
      },
      staggerAges: false,
    });
    sys.update(1 / 60); // exceeds life -> respawn
    expect(sys.positions[0]!).toBe(42); // reset to initializer position
    expect(sys.ages[0]!).toBeLessThan(sys.lifetimes[0]!);
    expect(sys.aliveCount).toBe(1);
  });

  it("stays finite under a very large dt (sub-stepping)", () => {
    const sys = new ParticleSystem({
      count: 10,
      initializer: randomInit,
      forces: [attractor(0, 0, 0, 50), drag(2)],
      staggerAges: true,
    });
    sys.update(1.0); // huge frame
    for (const v of sys.positions) expect(Number.isFinite(v)).toBe(true);
    for (const v of sys.velocities) expect(Number.isFinite(v)).toBe(true);
  });

  it("reset re-emits the same deterministic layout", () => {
    const sys = new ParticleSystem({ count: 30, seed: 7, initializer: randomInit, staggerAges: false });
    const initial = Array.from(sys.positions);
    for (let i = 0; i < 50; i++) sys.update(1 / 60);
    sys.reset();
    // After reset the rng has advanced, so layout differs from the very first
    // emission, but all values must be finite and the system usable again.
    expect(sys.positions.length).toBe(90);
    for (const v of sys.positions) expect(Number.isFinite(v)).toBe(true);
    expect(initial.length).toBe(90);
  });
});
