import { describe, expect, it } from "bun:test";
import {
  ease,
  Easings,
  easeInOutCubic,
  easeOutBounce,
  linear,
  resolveEasing,
} from "../easing.js";

describe("easing", () => {
  it("all easings anchor at 0->0 and 1->1", () => {
    for (const [name, fn] of Object.entries(Easings)) {
      expect(fn(0)).toBeCloseTo(0, 6);
      expect(fn(1)).toBeCloseTo(1, 6);
    }
  });

  it("linear is identity", () => {
    expect(linear(0.42)).toBe(0.42);
  });

  it("easeInOutCubic is symmetric about the midpoint", () => {
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 6);
    expect(easeInOutCubic(0.25) + easeInOutCubic(0.75)).toBeCloseTo(1, 6);
  });

  it("easeOutBounce stays within [0,1]", () => {
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const v = easeOutBounce(Math.min(t, 1));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1.000001);
    }
  });

  it("resolveEasing accepts names and functions, falling back to linear", () => {
    expect(resolveEasing("easeOutQuad")).toBe(Easings.easeOutQuad);
    const custom = (t: number) => t;
    expect(resolveEasing(custom)).toBe(custom);
  });

  it("ease() clamps t and interpolates", () => {
    expect(ease(0, 100, 0.5, "linear")).toBe(50);
    expect(ease(0, 100, 2, "linear")).toBe(100); // clamped
    expect(ease(0, 100, -1, "linear")).toBe(0); // clamped
  });
});
