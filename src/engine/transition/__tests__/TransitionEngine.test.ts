import { describe, expect, it, mock } from "bun:test";
import { SceneManager } from "../../scene/SceneManager.js";
import type { Scene } from "../../scene/types.js";
import { TransitionEngine } from "../TransitionEngine.js";

function scene(name: string): Scene {
  return { name, dispose: () => {} };
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Drive frames until the engine settles or a safety cap is hit. */
async function run(engine: TransitionEngine, dt = 0.1, maxFrames = 50): Promise<void> {
  for (let i = 0; i < maxFrames && engine.isTransitioning; i++) {
    engine.update(dt);
    await flush(); // let async scene activation resolve
  }
}

async function freshManager(): Promise<SceneManager> {
  const sm = new SceneManager();
  sm.register(scene("A")).register(scene("B")).register(scene("C"));
  await sm.activate("A");
  return sm;
}

describe("TransitionEngine", () => {
  it("transitions to a new scene and resolves on completion", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1, swapAt: 0.5 });

    const completed = mock(() => {});
    engine.events.on("complete", completed);

    const p = engine.to("B");
    await run(engine);
    await p;

    expect(sm.activeSceneName).toBe("B");
    expect(engine.isTransitioning).toBe(false);
    expect(engine.progress).toBe(1);
    expect(completed).toHaveBeenCalledTimes(1);
  });

  it("performs the scene swap around the configured midpoint", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1, swapAt: 0.5 });
    void engine.to("B");

    // Before the midpoint, A is still active.
    engine.update(0.3);
    await flush();
    expect(sm.activeSceneName).toBe("A");

    // Cross the midpoint -> swap to B.
    engine.update(0.3); // now at 0.6
    await flush();
    expect(sm.activeSceneName).toBe("B");
  });

  it("emits a single swap event", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1 });
    const swap = mock(() => {});
    engine.events.on("swap", swap);
    const p = engine.to("B");
    await run(engine);
    await p;
    expect(swap).toHaveBeenCalledTimes(1);
  });

  it("reports phase out before the swap and in after", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1, swapAt: 0.5 });
    void engine.to("B");
    engine.update(0.2);
    expect(engine.phase).toBe("out");
    engine.update(0.5); // past swap
    await flush();
    expect(engine.phase).toBe("in");
  });

  it("going to the already-active scene resolves immediately (no transition)", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm);
    await engine.to("A");
    expect(engine.isTransitioning).toBe(false);
  });

  it("queues a mid-transition retarget and runs it after the first completes", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1, swapAt: 0.5 });

    const pB = engine.to("B");
    engine.update(0.3); // partway to B
    const pC = engine.to("C"); // retarget while busy

    await run(engine); // finishes B, then auto-runs C
    await Promise.all([pB, pC]);

    expect(sm.activeSceneName).toBe("C");
    expect(engine.isTransitioning).toBe(false);
  });

  it("reinforcing the current target attaches to the same transition", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1 });
    const p1 = engine.to("B");
    engine.update(0.2);
    const p2 = engine.to("B"); // same target
    await run(engine);
    await Promise.all([p1, p2]);
    expect(sm.activeSceneName).toBe("B");
  });

  it("is instantaneous when motion is disabled (reduced motion)", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm, { duration: 1, enableMotion: false });
    const p = engine.to("B");
    await flush(); // begin() drives a synthetic tick; just let activation resolve
    await p;
    expect(sm.activeSceneName).toBe("B");
    expect(engine.isTransitioning).toBe(false);
  });

  it("rejects unknown destinations", async () => {
    const sm = await freshManager();
    const engine = new TransitionEngine(sm);
    await expect(engine.to("nope")).rejects.toThrow(/unknown scene/);
  });
});
