import { describe, expect, it, mock } from "bun:test";
import { Tween } from "../Tween.js";

describe("Tween", () => {
  it("interpolates from -> to over its duration (linear)", () => {
    const t = new Tween({ from: 0, to: 100, duration: 1, easing: "linear" });
    expect(t.value).toBe(0);
    t.update(0.5);
    expect(t.value).toBeCloseTo(50, 6);
    t.update(0.5);
    expect(t.value).toBe(100);
    expect(t.isComplete).toBe(true);
  });

  it("respects delay before progressing", () => {
    const onUpdate = mock(() => {});
    const t = new Tween({ from: 0, to: 1, duration: 1, delay: 0.5, easing: "linear", onUpdate });
    t.setTime(0.25);
    expect(t.value).toBe(0);
    expect(onUpdate).not.toHaveBeenCalled(); // still in delay window
    t.setTime(1.0); // 0.5s into the tween
    expect(t.value).toBeCloseTo(0.5, 6);
  });

  it("fires onComplete exactly once when crossing the end", () => {
    const onComplete = mock(() => {});
    const t = new Tween({ from: 0, to: 1, duration: 1, easing: "linear", onComplete });
    t.update(0.6);
    t.update(0.6); // crosses end
    t.update(0.6); // already complete
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("zero-duration tween snaps to the end value immediately", () => {
    const t = new Tween({ from: 5, to: 9, duration: 0 });
    expect(t.setTime(0)).toBe(9);
    expect(t.isComplete).toBe(true);
  });

  it("is seekable: scrubbing backwards re-arms completion", () => {
    const t = new Tween({ from: 0, to: 1, duration: 1, easing: "linear" });
    t.setTime(1);
    expect(t.isComplete).toBe(true);
    t.setTime(0.5);
    expect(t.isComplete).toBe(false);
    expect(t.value).toBeCloseTo(0.5, 6);
  });
});
