import { describe, expect, it, mock } from "bun:test";
import { EventBus } from "../EventBus.js";

interface Events {
  resize: { width: number; height: number };
  ready: void;
}

describe("EventBus", () => {
  it("delivers typed payloads to subscribers", () => {
    const bus = new EventBus<Events>();
    let received: { width: number; height: number } | null = null;
    bus.on("resize", (p) => {
      received = p;
    });
    bus.emit("resize", { width: 800, height: 600 });
    expect(received).toEqual({ width: 800, height: 600 });
  });

  it("unsubscribe stops delivery and is idempotent", () => {
    const bus = new EventBus<Events>();
    const handler = mock(() => {});
    const off = bus.on("ready", handler);
    bus.emit("ready", undefined);
    off();
    off(); // second call must be a no-op
    bus.emit("ready", undefined);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("once() fires exactly one time", () => {
    const bus = new EventBus<Events>();
    const handler = mock(() => {});
    bus.once("ready", handler);
    bus.emit("ready", undefined);
    bus.emit("ready", undefined);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(bus.listenerCount("ready")).toBe(0);
  });

  it("isolates errors so one bad handler does not block others", () => {
    const errors: string[] = [];
    const bus = new EventBus<Events>({ onError: (_e, evt) => errors.push(evt) });
    const good = mock(() => {});
    bus.on("ready", () => {
      throw new Error("boom");
    });
    bus.on("ready", good);
    bus.emit("ready", undefined);
    expect(good).toHaveBeenCalledTimes(1);
    expect(errors).toEqual(["ready"]);
  });

  it("supports (un)subscription during dispatch via snapshotting", () => {
    const bus = new EventBus<Events>();
    const calls: string[] = [];
    bus.on("ready", () => {
      calls.push("a");
      // Subscribing mid-dispatch must not affect the in-progress emit.
      bus.on("ready", () => calls.push("late"));
    });
    bus.on("ready", () => calls.push("b"));
    bus.emit("ready", undefined);
    expect(calls).toEqual(["a", "b"]);
  });
});
