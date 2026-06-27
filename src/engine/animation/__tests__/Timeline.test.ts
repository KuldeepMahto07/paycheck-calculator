import { describe, expect, it, mock } from "bun:test";
import { Timeline } from "../Timeline.js";
import { Tween } from "../Tween.js";

describe("Timeline", () => {
  it("appends tweens sequentially and computes total duration", () => {
    const tl = new Timeline();
    tl.add(new Tween({ from: 0, to: 1, duration: 1 }));
    tl.add(new Tween({ from: 0, to: 1, duration: 2 }));
    expect(tl.duration).toBe(3);
  });

  it("drives sequential tweens by the shared head time", () => {
    const aOut = mock((_v: number) => {});
    const bOut = mock((_v: number) => {});
    const tl = new Timeline();
    tl.add(new Tween({ from: 0, to: 10, duration: 1, easing: "linear", onUpdate: aOut }));
    tl.add(new Tween({ from: 0, to: 20, duration: 1, easing: "linear", onUpdate: bOut }));
    tl.play();

    tl.update(0.5); // mid first tween
    expect(aOut.mock.calls.at(-1)?.[0]).toBeCloseTo(5, 6);
    expect(bOut).not.toHaveBeenCalled(); // second tween not active yet

    tl.update(1.0); // now 1.5s -> 0.5s into second tween
    expect(bOut.mock.calls.at(-1)?.[0]).toBeCloseTo(10, 6);
  });

  it("supports overlapping tweens via explicit offsets", () => {
    const tl = new Timeline();
    tl.add(new Tween({ from: 0, to: 1, duration: 2 }), 0);
    tl.add(new Tween({ from: 0, to: 1, duration: 2 }), 1); // overlaps
    expect(tl.duration).toBe(3);
  });

  it("fires onComplete once and stops at the end", () => {
    const onComplete = mock(() => {});
    const tl = new Timeline({ onComplete });
    tl.add(new Tween({ from: 0, to: 1, duration: 1 }));
    tl.play();
    tl.update(0.6);
    tl.update(0.6); // crosses end
    tl.update(0.6);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(tl.isPlaying).toBe(false);
    expect(tl.currentTime).toBe(1);
  });

  it("seek() applies state without requiring play", () => {
    const out = mock((_v: number) => {});
    const tl = new Timeline();
    tl.add(new Tween({ from: 0, to: 100, duration: 2, easing: "linear", onUpdate: out }));
    tl.seek(1); // halfway
    expect(out.mock.calls.at(-1)?.[0]).toBeCloseTo(50, 6);
    expect(tl.isPlaying).toBe(false);
  });

  it("loops when configured, preserving overshoot", () => {
    const tl = new Timeline({ loop: true });
    tl.add(new Tween({ from: 0, to: 1, duration: 1, easing: "linear" }));
    tl.play();
    tl.update(1.25); // 0.25 past the end
    expect(tl.currentTime).toBeCloseTo(0.25, 6);
    expect(tl.isPlaying).toBe(true);
  });
});
