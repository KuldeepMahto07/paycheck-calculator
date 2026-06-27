import { describe, expect, it, mock } from "bun:test";
import { Ticker } from "../Ticker.js";
import { TickPriority } from "../types.js";
import { ManualClock, ManualScheduler } from "./harness.js";

function makeTicker(opts: Partial<{ fixedHz: number; maxSubSteps: number }> = {}) {
  const clock = new ManualClock(0);
  const scheduler = new ManualScheduler(clock);
  const ticker = new Ticker({
    now: clock.now,
    scheduler,
    fixedHz: opts.fixedHz ?? 60,
    maxSubSteps: opts.maxSubSteps ?? 5,
  });
  return { clock, scheduler, ticker };
}

describe("Ticker", () => {
  it("invokes variable-step subscribers once per frame", () => {
    const { scheduler, ticker } = makeTicker();
    const handler = mock(() => {});
    ticker.onTick(handler);
    ticker.start();
    scheduler.run(3, 16);
    expect(handler).toHaveBeenCalledTimes(3);
    ticker.stop();
  });

  it("runs fixed-step exactly once per frame at matching rate", () => {
    const { scheduler, ticker } = makeTicker({ fixedHz: 60 });
    const fixed = mock(() => {});
    ticker.onFixedTick(fixed);
    ticker.start();
    // 10 frames at ~16.67ms ≈ 166ms => ~10 fixed steps of 16.67ms.
    scheduler.run(10, 1000 / 60);
    expect(fixed).toHaveBeenCalledTimes(10);
    ticker.stop();
  });

  it("accumulates multiple fixed steps in a single long frame", () => {
    const { scheduler, ticker } = makeTicker({ fixedHz: 100 }); // 10ms step
    const fixed = mock(() => {});
    ticker.onFixedTick(fixed);
    ticker.start();
    // One 35ms frame => 3 full 10ms steps (5ms remains in accumulator).
    scheduler.run(1, 35);
    expect(fixed).toHaveBeenCalledTimes(3);
    ticker.stop();
  });

  it("caps fixed sub-steps to prevent the spiral of death", () => {
    const { scheduler, ticker } = makeTicker({ fixedHz: 240, maxSubSteps: 4 }); // ~4.16ms step
    const fixed = mock(() => {});
    ticker.onFixedTick(fixed);
    ticker.start();
    // A 1s frame would imply ~240 steps; must be capped at 4.
    scheduler.run(1, 1000);
    expect(fixed).toHaveBeenCalledTimes(4);
    ticker.stop();
  });

  it("dispatches subscribers in ascending priority order", () => {
    const { scheduler, ticker } = makeTicker();
    const order: string[] = [];
    ticker.onTick(() => order.push("render"), TickPriority.Render);
    ticker.onTick(() => order.push("camera"), TickPriority.Camera);
    ticker.onTick(() => order.push("scene"), TickPriority.Scene);
    ticker.start();
    scheduler.run(1, 16);
    expect(order).toEqual(["camera", "scene", "render"]);
    ticker.stop();
  });

  it("always runs late-tick subscribers after every onTick", () => {
    const { scheduler, ticker } = makeTicker();
    const order: string[] = [];
    ticker.onLateTick(() => order.push("post"), TickPriority.Post);
    ticker.onTick(() => order.push("render"), TickPriority.Render);
    ticker.start();
    scheduler.run(1, 16);
    expect(order).toEqual(["render", "post"]);
    ticker.stop();
  });

  it("unsubscribe removes a handler from future frames", () => {
    const { scheduler, ticker } = makeTicker();
    const handler = mock(() => {});
    const off = ticker.onTick(handler);
    ticker.start();
    scheduler.run(1, 16);
    off();
    scheduler.run(2, 16);
    expect(handler).toHaveBeenCalledTimes(1);
    ticker.stop();
  });

  it("stop() cancels the pending frame and halts the loop", () => {
    const { scheduler, ticker } = makeTicker();
    const handler = mock(() => {});
    ticker.onTick(handler);
    ticker.start();
    expect(scheduler.pending).toBe(1);
    ticker.stop();
    expect(scheduler.pending).toBe(0);
    scheduler.run(3, 16);
    expect(handler).toHaveBeenCalledTimes(0);
  });

  it("start() is idempotent (no duplicate RAF subscriptions)", () => {
    const { scheduler, ticker } = makeTicker();
    ticker.start();
    ticker.start();
    expect(scheduler.pending).toBe(1);
    ticker.stop();
  });

  it("reports a positive smoothed fps after steady frames", () => {
    const { scheduler, ticker } = makeTicker();
    ticker.onTick(() => {});
    ticker.start();
    scheduler.run(30, 1000 / 60);
    expect(ticker.fps).toBeGreaterThan(50);
    expect(ticker.fps).toBeLessThan(70);
    ticker.stop();
  });
});
