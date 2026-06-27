import { describe, expect, it } from "bun:test";
import { damp, dampAngle, decayFactor } from "../damp.js";

describe("damp", () => {
  it("decayFactor is 0 at dt=0 and approaches 1 for large dt", () => {
    expect(decayFactor(5, 0)).toBe(0);
    expect(decayFactor(5, 100)).toBeCloseTo(1, 6);
  });

  it("moves toward target and converges", () => {
    let v = 0;
    for (let i = 0; i < 240; i++) v = damp(v, 1, 8, 1 / 60);
    expect(v).toBeCloseTo(1, 3);
  });

  it("is frame-rate independent (same elapsed time => same result)", () => {
    // One big step vs many small steps over the same 1s should land very close.
    const oneStep = damp(0, 1, 4, 1);

    let many = 0;
    for (let i = 0; i < 1000; i++) many = damp(many, 1, 4, 1 / 1000);

    // exp decay is exact under composition, so these match closely.
    expect(many).toBeCloseTo(oneStep, 4);
    expect(oneStep).toBeCloseTo(1 - Math.exp(-4), 6);
  });

  it("dampAngle wraps across the +/-PI seam", () => {
    const start = (350 / 180) * Math.PI;
    const target = (10 / 180) * Math.PI;
    const next = dampAngle(start, target, 10, 1 / 60);
    // Should increase past 360 (i.e. move forward), not jump backwards.
    expect(next).toBeGreaterThan(start);
  });
});
