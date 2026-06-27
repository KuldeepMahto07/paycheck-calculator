import { describe, expect, it } from "bun:test";
import { RenderGraph } from "../RenderGraph.js";
import { RenderTargetPool } from "../RenderTargetPool.js";
import { FakeFactory, FakeTarget, RecordingPass } from "./harness.js";

function setup() {
  const factory = new FakeFactory();
  const pool = new RenderTargetPool(factory);
  const graph = new RenderGraph(pool);
  const scene = new FakeTarget(800, 600, "scene");
  const frame = { sceneColor: scene, width: 800, height: 600, frame: 1 };
  return { factory, pool, graph, scene, frame };
}

describe("RenderGraph", () => {
  it("is a no-op with no enabled passes", () => {
    const { graph, frame, pool } = setup();
    graph.render(frame);
    expect(pool.stats.created).toBe(0); // no scratch buffers allocated
  });

  it("orders passes by `order` regardless of insertion order", () => {
    const { graph } = setup();
    graph.add(new RecordingPass("c", 30));
    graph.add(new RecordingPass("a", 10));
    graph.add(new RecordingPass("b", 20));
    expect(graph.activePasses.map((p) => p.name)).toEqual(["a", "b", "c"]);
  });

  it("skips disabled passes", () => {
    const { graph } = setup();
    graph.add(new RecordingPass("a", 10));
    graph.add(new RecordingPass("b", 20));
    graph.setEnabled("a", false);
    expect(graph.activePasses.map((p) => p.name)).toEqual(["b"]);
  });

  it("single pass reads the scene and writes to the screen (null output)", () => {
    const { graph, frame, scene } = setup();
    const pass = new RecordingPass("only", 10);
    graph.add(pass);
    graph.render(frame);
    expect(pass.log).toEqual([{ inId: scene.id, outId: null }]);
  });

  it("ping-pongs: first reads scene, last writes screen, no read==write", () => {
    const { graph, frame, scene } = setup();
    const a = new RecordingPass("a", 10);
    const b = new RecordingPass("b", 20);
    const c = new RecordingPass("c", 30);
    graph.add(a).add(b).add(c);

    graph.render(frame);

    // a: scene -> bufferX ; b: bufferX -> bufferY ; c: bufferY -> screen
    expect(a.log[0]!.inId).toBe(scene.id);
    expect(a.log[0]!.outId).not.toBeNull();
    expect(b.log[0]!.inId).toBe(a.log[0]!.outId); // b reads what a wrote
    expect(b.log[0]!.outId).not.toBe(b.log[0]!.inId); // never read==write
    expect(c.log[0]!.inId).toBe(b.log[0]!.outId);
    expect(c.log[0]!.outId).toBeNull(); // final -> screen
  });

  it("uses exactly two scratch buffers for a multi-pass chain and releases them", () => {
    const { graph, frame, pool } = setup();
    graph.add(new RecordingPass("a", 10));
    graph.add(new RecordingPass("b", 20));
    graph.add(new RecordingPass("c", 30));

    graph.render(frame);
    expect(pool.stats.created).toBe(2); // bufferA + bufferB only
    expect(pool.stats.inUse).toBe(0); // all released after the frame

    // Next frame reuses them (no new allocations).
    graph.render({ ...frame, frame: 2 });
    expect(pool.stats.created).toBe(2);
    expect(pool.stats.reused).toBe(2);
  });

  it("propagates setSize to passes and prunes stale pooled targets", () => {
    const { graph, frame, pool } = setup();
    const pass = new RecordingPass("a", 10);
    graph.add(pass);
    graph.render(frame); // allocate at 800x600, release to idle
    expect(pool.stats.idle).toBe(1);

    graph.setSize(1024, 768);
    expect(pass.sizes.at(-1)).toEqual([1024, 768]);
    expect(pool.stats.idle).toBe(0); // old-size scratch pruned
  });

  it("dispose disposes every pass", () => {
    const { graph } = setup();
    const a = new RecordingPass("a", 10);
    const b = new RecordingPass("b", 20);
    graph.add(a).add(b);
    graph.dispose();
    expect(a.disposed && b.disposed).toBe(true);
    graph.render({ sceneColor: new FakeTarget(1, 1, "s"), width: 1, height: 1, frame: 9 });
    expect(a.log.length).toBe(0); // no-op after dispose
  });
});
