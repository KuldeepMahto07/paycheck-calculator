import { describe, expect, it } from "bun:test";
import { ScrollSignal } from "../ScrollSignal.js";

describe("ScrollSignal", () => {
  it("smooths toward the raw scroll target", () => {
    const s = new ScrollSignal({ smoothing: 10 });
    s.setRaw(500, 1000);
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    expect(s.position).toBeCloseTo(500, 0);
  });

  it("computes normalized progress in [0,1]", () => {
    const s = new ScrollSignal({ smoothing: 50 });
    s.setRaw(250, 1000);
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    expect(s.progress).toBeCloseTo(0.25, 2);
  });

  it("clamps the raw offset to [0, maxScroll]", () => {
    const s = new ScrollSignal();
    s.setRaw(5000, 1000);
    expect(s.raw).toBe(1000);
    s.setRaw(-50, 1000);
    expect(s.raw).toBe(0);
  });

  it("reports direction and velocity while moving, then settles", () => {
    const s = new ScrollSignal({ smoothing: 12 });
    s.setRaw(800, 1000);
    s.update(1 / 60);
    expect(s.velocity).toBeGreaterThan(0);
    expect(s.direction).toBe(1);
    for (let i = 0; i < 400; i++) s.update(1 / 60);
    expect(s.direction).toBe(0); // settled
  });

  it("guards against a zero max (no division by zero)", () => {
    const s = new ScrollSignal();
    s.setRaw(0, 0);
    s.update(1 / 60);
    expect(Number.isFinite(s.progress)).toBe(true);
    expect(s.progress).toBe(0);
  });
});
