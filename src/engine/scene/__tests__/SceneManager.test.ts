import { describe, expect, it, mock } from "bun:test";
import { SceneManager } from "../SceneManager.js";
import type { Scene } from "../types.js";

function makeScene(name: string) {
  const calls: string[] = [];
  const scene: Scene = {
    name,
    init: mock(async () => {
      calls.push("init");
    }),
    start: mock(() => {
      calls.push("start");
    }),
    stop: mock(() => {
      calls.push("stop");
    }),
    dispose: mock(() => {
      calls.push("dispose");
    }),
  };
  return { scene, calls };
}

describe("SceneManager", () => {
  it("activates a scene: init once, then start", async () => {
    const mgr = new SceneManager();
    const { scene, calls } = makeScene("hero");
    mgr.register(scene);
    await mgr.activate("hero");
    expect(calls).toEqual(["init", "start"]);
    expect(mgr.activeSceneName).toBe("hero");
  });

  it("deactivates the previous scene before starting the next", async () => {
    const mgr = new SceneManager();
    const a = makeScene("a");
    const b = makeScene("b");
    mgr.register(a.scene).register(b.scene);

    await mgr.activate("a");
    await mgr.activate("b");

    expect(a.calls).toEqual(["init", "start", "stop"]);
    expect(b.calls).toEqual(["init", "start"]);
    expect(mgr.active?.name).toBe("b");
  });

  it("does not re-init a scene on re-activation", async () => {
    const mgr = new SceneManager();
    const a = makeScene("a");
    const b = makeScene("b");
    mgr.register(a.scene).register(b.scene);

    await mgr.activate("a");
    await mgr.activate("b");
    await mgr.activate("a"); // back to a

    const initCount = a.calls.filter((c) => c === "init").length;
    expect(initCount).toBe(1);
  });

  it("activating the already-active scene is a no-op", async () => {
    const mgr = new SceneManager();
    const { scene, calls } = makeScene("only");
    mgr.register(scene);
    await mgr.activate("only");
    await mgr.activate("only");
    expect(calls).toEqual(["init", "start"]); // not started twice
  });

  it("emits activated/deactivated events", async () => {
    const mgr = new SceneManager();
    mgr.register(makeScene("a").scene).register(makeScene("b").scene);
    const activated: string[] = [];
    const deactivated: string[] = [];
    mgr.events.on("activated", (p) => activated.push(p.name));
    mgr.events.on("deactivated", (p) => deactivated.push(p.name));
    await mgr.activate("a");
    await mgr.activate("b");
    expect(activated).toEqual(["a", "b"]);
    expect(deactivated).toEqual(["a"]);
  });

  it("throws on duplicate registration and unknown activation", async () => {
    const mgr = new SceneManager();
    mgr.register(makeScene("dup").scene);
    expect(() => mgr.register(makeScene("dup").scene)).toThrow();
    await expect(mgr.activate("nope")).rejects.toThrow();
  });

  it("dispose tears down every scene exactly once", async () => {
    const mgr = new SceneManager();
    const a = makeScene("a");
    const b = makeScene("b");
    mgr.register(a.scene).register(b.scene);
    await mgr.activate("a");
    mgr.dispose();
    expect(a.calls.filter((c) => c === "dispose").length).toBe(1);
    expect(b.calls.filter((c) => c === "dispose").length).toBe(1);
    await expect(mgr.activate("a")).rejects.toThrow();
  });
});
