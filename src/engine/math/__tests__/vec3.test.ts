import { describe, expect, it } from "bun:test";
import { Vec3 } from "../vec3.js";

describe("Vec3", () => {
  it("basic in-place ops mutate and return this for chaining", () => {
    const v = new Vec3(1, 2, 3);
    const r = v.add({ x: 1, y: 1, z: 1 }).scale(2);
    expect(r).toBe(v); // same instance (no allocation)
    expect(v.toArray()).toEqual([4, 6, 8]);
  });

  it("addScaled performs a fused multiply-add", () => {
    const v = new Vec3(0, 0, 0);
    v.addScaled({ x: 2, y: 0, z: -1 }, 3);
    expect(v.toArray()).toEqual([6, 0, -3]);
  });

  it("length / distanceTo", () => {
    expect(new Vec3(3, 4, 0).length()).toBe(5);
    expect(new Vec3(0, 0, 0).distanceTo({ x: 0, y: 0, z: 2 })).toBe(2);
  });

  it("normalize is safe on the zero vector", () => {
    const z = new Vec3(0, 0, 0).normalize();
    expect(z.toArray()).toEqual([0, 0, 0]);
    const n = new Vec3(0, 5, 0).normalize();
    expect(n.toArray()).toEqual([0, 1, 0]);
  });

  it("lerp and damp move toward a target", () => {
    const v = new Vec3(0, 0, 0);
    v.lerp({ x: 10, y: 0, z: 0 }, 0.5);
    expect(v.x).toBe(5);

    const d = new Vec3(0, 0, 0);
    for (let i = 0; i < 240; i++) d.damp({ x: 1, y: 2, z: 3 }, 8, 1 / 60);
    expect(d.equals({ x: 1, y: 2, z: 3 }, 1e-3)).toBe(true);
  });

  it("clone is independent", () => {
    const a = new Vec3(1, 1, 1);
    const b = a.clone();
    b.add({ x: 1, y: 1, z: 1 });
    expect(a.toArray()).toEqual([1, 1, 1]);
    expect(b.toArray()).toEqual([2, 2, 2]);
  });
});
