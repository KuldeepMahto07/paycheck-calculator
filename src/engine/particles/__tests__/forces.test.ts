import { describe, expect, it } from "bun:test";
import { attractor, constantForce, drag, flowField, swirlY } from "../forces.js";
import { ForceAccumulator, type ParticleView } from "../types.js";

const view = (over: Partial<ParticleView> = {}): ParticleView => ({
  index: 0,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  age: 0,
  life: 1,
  ...over,
});

describe("force fields", () => {
  it("constantForce adds a fixed vector", () => {
    const acc = new ForceAccumulator();
    constantForce(1, -2, 3).apply(view(), acc, 0);
    expect([acc.ax, acc.ay, acc.az]).toEqual([1, -2, 3]);
  });

  it("drag opposes velocity", () => {
    const acc = new ForceAccumulator();
    drag(0.5).apply(view({ vx: 4, vy: -2, vz: 0 }), acc, 0);
    expect([acc.ax, acc.ay, acc.az]).toEqual([-2, 1, 0]);
  });

  it("attractor points toward the center and is finite at the center", () => {
    const acc = new ForceAccumulator();
    attractor(10, 0, 0, 5).apply(view({ x: 0 }), acc, 0);
    expect(acc.ax).toBeGreaterThan(0); // pulled toward +x

    const accCenter = new ForceAccumulator();
    attractor(0, 0, 0, 5).apply(view({ x: 0, y: 0, z: 0 }), accCenter, 0);
    expect(Number.isFinite(accCenter.ax)).toBe(true); // softening prevents NaN
  });

  it("swirlY is tangential (perpendicular to the radial vector in XZ)", () => {
    const acc = new ForceAccumulator();
    const p = view({ x: 1, y: 0, z: 0 });
    swirlY(2).apply(p, acc, 0);
    // radial = (1,0,0); force = (-z, 0, x)*s = (0,0,2): dot(radial, force) == 0
    const dot = p.x * acc.ax + p.z * acc.az;
    expect(dot).toBeCloseTo(0, 6);
    expect(acc.az).toBeCloseTo(2, 6);
  });

  it("flowField is bounded by its strength", () => {
    const acc = new ForceAccumulator();
    flowField(1, 0.5).apply(view({ x: 3, y: -2, z: 1 }), acc, 10);
    // Each component is (sin - cos) in [-2, 2] times strength.
    for (const c of [acc.ax, acc.ay, acc.az]) {
      expect(Math.abs(c)).toBeLessThanOrEqual(2 + 1e-6);
    }
  });
});
