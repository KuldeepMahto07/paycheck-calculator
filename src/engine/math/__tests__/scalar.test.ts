import { describe, expect, it } from "bun:test";
import {
  approxEqual,
  clamp,
  deltaAngle,
  euclideanMod,
  inverseLerp,
  lerp,
  mapRange,
  pingPong,
  saturate,
  smoothstep,
  smootherstep,
  snap,
  TAU,
} from "../scalar.js";

describe("scalar", () => {
  it("clamp / saturate", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(saturate(2)).toBe(1);
    expect(saturate(-2)).toBe(0);
  });

  it("lerp / inverseLerp round-trip", () => {
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(inverseLerp(0, 10, 5)).toBe(0.5);
    expect(inverseLerp(4, 4, 4)).toBe(0); // degenerate range guarded
  });

  it("mapRange with and without clamp", () => {
    expect(mapRange(5, 0, 10, 0, 100)).toBe(50);
    expect(mapRange(15, 0, 10, 0, 100)).toBe(150);
    expect(mapRange(15, 0, 10, 0, 100, true)).toBe(100);
  });

  it("smoothstep / smootherstep bounds and midpoint", () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
  });

  it("euclideanMod always matches sign of divisor", () => {
    expect(euclideanMod(-1, 4)).toBe(3);
    expect(euclideanMod(5, 4)).toBe(1);
  });

  it("pingPong bounces in range", () => {
    expect(pingPong(0, 1)).toBe(0);
    expect(pingPong(1, 1)).toBe(1);
    expect(pingPong(1.5, 1)).toBeCloseTo(0.5, 6);
    expect(pingPong(2, 1)).toBe(0);
  });

  it("snap and approxEqual", () => {
    expect(snap(7, 5)).toBe(5);
    expect(snap(8, 5)).toBe(10);
    expect(snap(3, 0)).toBe(3);
    expect(approxEqual(0.1 + 0.2, 0.3)).toBe(true);
  });

  it("deltaAngle takes the shortest path", () => {
    expect(deltaAngle(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 6);
    // from ~350deg to ~10deg should be +20deg, not -340deg
    expect(deltaAngle((350 / 180) * Math.PI, (10 / 180) * Math.PI)).toBeCloseTo(
      (20 / 180) * Math.PI,
      6,
    );
    expect(TAU).toBeCloseTo(Math.PI * 2, 12);
  });
});
