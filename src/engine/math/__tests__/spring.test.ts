import { describe, expect, it } from "bun:test";
import { Spring } from "../spring.js";

describe("Spring", () => {
  it("settles at its target", () => {
    const s = new Spring(0);
    s.target = 10;
    for (let i = 0; i < 600 && !s.isSettled; i++) s.update(1 / 60);
    expect(s.isSettled).toBe(true);
    expect(s.value).toBeCloseTo(10, 3);
  });

  it("reset clears velocity and snaps value", () => {
    const s = new Spring(0);
    s.target = 100;
    s.update(1 / 60);
    s.reset(5);
    expect(s.value).toBe(5);
    expect(s.target).toBe(5);
    expect(s.isSettled).toBe(true);
  });

  it("dt<=0 is a no-op", () => {
    const s = new Spring(3);
    s.target = 9;
    expect(s.update(0)).toBe(3);
    expect(s.update(-1)).toBe(3);
  });

  it("stays stable (no NaN/explosion) for a stiff spring with a large dt", () => {
    const s = new Spring(0, { stiffness: 2000, damping: 20, mass: 1 });
    s.target = 1;
    // A single huge dt would explode without sub-stepping.
    const v = s.update(1.0);
    expect(Number.isFinite(v)).toBe(true);
    expect(Math.abs(v)).toBeLessThan(1000);
  });

  it("retargeting mid-flight carries velocity smoothly", () => {
    const s = new Spring(0, { stiffness: 120, damping: 14 });
    s.target = 10;
    for (let i = 0; i < 10; i++) s.update(1 / 60);
    const mid = s.value;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(10);
    s.target = -5;
    for (let i = 0; i < 600 && !s.isSettled; i++) s.update(1 / 60);
    expect(s.value).toBeCloseTo(-5, 2);
  });
});
