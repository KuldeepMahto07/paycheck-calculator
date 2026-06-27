import { describe, expect, it, mock } from "bun:test";
import { AssetManager } from "../AssetManager.js";
import { AutoLoader, ControlledLoader, flush } from "./harness.js";

describe("AssetManager", () => {
  it("loads assets and exposes them via get()/has()", async () => {
    const mgr = new AssetManager({
      loaders: { json: new AutoLoader((url) => ({ url })) },
    });
    mgr.add({ key: "a", url: "/a.json", type: "json" });
    await mgr.start();
    expect(mgr.has("a")).toBe(true);
    expect(mgr.get<{ url: string }>("a")).toEqual({ url: "/a.json" });
  });

  it("dedupes by key", async () => {
    const loader = new ControlledLoader();
    const mgr = new AssetManager({ loaders: { t: loader } });
    mgr.add({ key: "dup", url: "/x", type: "t" });
    mgr.add({ key: "dup", url: "/x", type: "t" }); // ignored
    expect(mgr.progress.total).toBe(1);
    void mgr.start();
    expect(loader.starts.length).toBe(1);
  });

  it("respects the concurrency limit", async () => {
    const loader = new ControlledLoader();
    const mgr = new AssetManager({ loaders: { t: loader }, concurrency: 2 });
    for (let i = 0; i < 5; i++) mgr.add({ key: `k${i}`, url: `/${i}`, type: "t" });

    const done = mgr.start();
    expect(loader.active).toBe(2); // only 2 in flight
    expect(loader.maxActive).toBe(2);

    // Drain: settling one frees a slot for the next.
    for (let i = 0; i < 5; i++) {
      loader.settle(loader.starts[loader.starts.length - 1]!);
      await flush();
    }
    loader.starts.forEach((u) => loader.settle(u));
    await done;
    expect(loader.maxActive).toBe(2);
  });

  it("loads in priority order (higher first)", async () => {
    const loader = new AutoLoader();
    const mgr = new AssetManager({ loaders: { t: loader }, concurrency: 1 });
    mgr.add({ key: "low", url: "/low", type: "t", priority: 1 });
    mgr.add({ key: "high", url: "/high", type: "t", priority: 10 });
    mgr.add({ key: "mid", url: "/mid", type: "t", priority: 5 });

    const order: string[] = [];
    mgr.events.on("loaded", (e) => order.push(e.key));
    await mgr.start();
    expect(order).toEqual(["high", "mid", "low"]);
  });

  it("reports weighted progress (heavy assets dominate the bar)", async () => {
    const loader = new ControlledLoader();
    const mgr = new AssetManager({ loaders: { t: loader }, concurrency: 2 });
    mgr.add({ key: "light", url: "/light", type: "t", weight: 1 });
    mgr.add({ key: "heavy", url: "/heavy", type: "t", weight: 3 });

    let last = mgr.progress;
    mgr.events.on("progress", (p) => {
      last = p;
    });

    const done = mgr.start();
    loader.settle("/heavy"); // 3 of 4 weight done
    await flush();
    expect(last.ratio).toBeCloseTo(0.75, 6);

    loader.settle("/light");
    await done;
    expect(last.ratio).toBe(1);
  });

  it("isolates a failing load: emits error, others still load, completes", async () => {
    const ok = new AutoLoader((url) => ({ url }));
    const bad: ControlledLoader = new ControlledLoader();
    const mgr = new AssetManager({ loaders: { ok, bad }, concurrency: 2 });
    mgr.add({ key: "good", url: "/good", type: "ok" });
    mgr.add({ key: "broken", url: "/broken", type: "bad" });

    const errors: string[] = [];
    mgr.events.on("error", (e) => errors.push(e.key));
    const completed = mock(() => {});
    mgr.events.on("complete", completed);

    const done = mgr.start();
    await flush();
    bad.fail("/broken");
    await done;

    expect(errors).toEqual(["broken"]);
    expect(mgr.has("good")).toBe(true);
    expect(completed).toHaveBeenCalledTimes(1);
  });

  it("surfaces a missing-loader as an error without stalling", async () => {
    const mgr = new AssetManager({ loaders: {} });
    const errors: unknown[] = [];
    mgr.events.on("error", (e) => errors.push(e.error));
    mgr.add({ key: "x", url: "/x", type: "nonexistent" });
    await mgr.start();
    expect(errors.length).toBe(1);
    expect(mgr.progress.ratio).toBe(1);
  });

  it("dispose() disposes Disposable assets and prevents restart", async () => {
    const disposeSpy = mock(() => {});
    const mgr = new AssetManager({
      loaders: { t: new AutoLoader(() => ({ dispose: disposeSpy })) },
    });
    mgr.add({ key: "a", url: "/a", type: "t" });
    await mgr.start();

    mgr.dispose();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    await expect(mgr.start()).rejects.toThrow();
  });
});
