import { describe, expect, it } from "bun:test";
import { Clock } from "../Clock.js";
import { ManualClock } from "./harness.js";

describe("Clock", () => {
  it("auto-starts and reports zero delta on the first tick", () => {
    const mc = new ManualClock(1000);
    const clock = new Clock({ now: mc.now });
    const sample = clock.tick();
    expect(sample.delta).toBe(0);
    expect(sample.frame).toBe(1);
  });

  it("computes delta in seconds from millisecond source", () => {
    const mc = new ManualClock(0);
    const clock = new Clock({ now: mc.now });
    clock.tick(); // anchor
    mc.advance(16); // ~one 60fps frame
    const sample = clock.tick();
    expect(sample.delta).toBeCloseTo(0.016, 6);
    expect(sample.elapsed).toBeCloseTo(0.016, 6);
    expect(sample.frame).toBe(2);
  });

  it("clamps long frames to maxDelta (spiral-of-death guard)", () => {
    const mc = new ManualClock(0);
    const clock = new Clock({ now: mc.now, maxDelta: 0.1 });
    clock.tick();
    mc.advance(5000); // 5s stall (e.g. background tab)
    const sample = clock.tick();
    expect(sample.delta).toBe(0.1);
    expect(sample.elapsed).toBe(0.1);
  });

  it("never reports negative delta when the clock moves backwards", () => {
    const mc = new ManualClock(1000);
    const clock = new Clock({ now: mc.now });
    clock.tick();
    mc.advance(-200); // simulated clock adjustment
    const sample = clock.tick();
    expect(sample.delta).toBe(0);
  });

  it("reset() zeroes counters", () => {
    const mc = new ManualClock(0);
    const clock = new Clock({ now: mc.now });
    clock.tick();
    mc.advance(16);
    clock.tick();
    clock.reset();
    expect(clock.elapsed).toBe(0);
    expect(clock.frame).toBe(0);
  });
});
