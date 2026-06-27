import { describe, expect, it } from "bun:test";
import { PointerSignal } from "../PointerSignal.js";

describe("PointerSignal", () => {
  it("normalizes client coordinates to [-1,1] with +Y up", () => {
    const p = new PointerSignal();
    p.setFromClient(0, 0, 800, 600); // top-left
    expect(p.raw).toEqual({ x: -1, y: 1 });
    p.setFromClient(800, 600, 800, 600); // bottom-right
    expect(p.raw).toEqual({ x: 1, y: -1 });
    p.setFromClient(400, 300, 800, 600); // center
    expect(p.raw.x).toBeCloseTo(0, 6);
    expect(p.raw.y).toBeCloseTo(0, 6);
  });

  it("smoothed position converges toward the raw target", () => {
    const p = new PointerSignal({ smoothing: 12 });
    p.setRaw(1, 1);
    for (let i = 0; i < 120; i++) p.update(1 / 60);
    expect(p.position.x).toBeCloseTo(1, 2);
    expect(p.position.y).toBeCloseTo(1, 2);
  });

  it("derives a nonzero velocity while moving and ~zero at rest", () => {
    const p = new PointerSignal({ smoothing: 12 });
    p.setRaw(1, 0);
    p.update(1 / 60);
    expect(p.velocity.x).toBeGreaterThan(0);
    for (let i = 0; i < 300; i++) p.update(1 / 60);
    expect(Math.abs(p.velocity.x)).toBeLessThan(1e-2);
  });

  it("ignores invalid viewport sizes", () => {
    const p = new PointerSignal();
    p.setFromClient(100, 100, 0, 0);
    expect(p.raw).toEqual({ x: 0, y: 0 });
    expect(p.isActive).toBe(false);
  });

  it("tracks idle state based on movement", () => {
    const p = new PointerSignal({ idleDelay: 1 });
    expect(p.isIdle).toBe(true); // never moved -> idle
    p.setRaw(0.5, 0.5);
    expect(p.isIdle).toBe(false);
    for (let i = 0; i < 30; i++) p.update(1 / 60); // 0.5s elapsed
    expect(p.isIdle).toBe(false);
    for (let i = 0; i < 45; i++) p.update(1 / 60); // >1s total
    expect(p.isIdle).toBe(true);
  });

  it("reports pointer-down state and speed magnitude", () => {
    const p = new PointerSignal();
    expect(p.isDown).toBe(false);
    p.setDown(true);
    expect(p.isDown).toBe(true);
    p.setRaw(1, 1);
    p.update(1 / 60);
    expect(p.speed).toBeCloseTo(Math.hypot(p.velocity.x, p.velocity.y), 6);
  });
});
