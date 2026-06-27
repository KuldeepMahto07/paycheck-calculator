import { describe, expect, it } from "bun:test";
import { RenderTargetPool } from "../RenderTargetPool.js";
import { FakeFactory, FakeTarget } from "./harness.js";

const desc = (w: number, h: number, format = "rgba8") => ({ width: w, height: h, format });

describe("RenderTargetPool", () => {
  it("reuses a released target with a matching descriptor", () => {
    const factory = new FakeFactory();
    const pool = new RenderTargetPool(factory);

    const a = pool.acquire(desc(800, 600));
    pool.release(a);
    const b = pool.acquire(desc(800, 600));

    expect(b).toBe(a); // same instance reused
    expect(pool.stats.created).toBe(1);
    expect(pool.stats.reused).toBe(1);
  });

  it("creates distinct targets for differing descriptors", () => {
    const factory = new FakeFactory();
    const pool = new RenderTargetPool(factory);

    pool.acquire(desc(800, 600));
    pool.acquire(desc(400, 300)); // different size
    pool.acquire(desc(800, 600, "rgba16f")); // different format

    expect(pool.stats.created).toBe(3);
    expect(pool.stats.reused).toBe(0);
  });

  it("tracks inUse and idle counts", () => {
    const pool = new RenderTargetPool(new FakeFactory());
    const a = pool.acquire(desc(100, 100));
    const b = pool.acquire(desc(100, 100));
    expect(pool.stats.inUse).toBe(2);
    pool.release(a);
    expect(pool.stats.inUse).toBe(1);
    expect(pool.stats.idle).toBe(1);
    pool.release(b);
    expect(pool.stats.idle).toBe(2);
  });

  it("prune disposes idle targets (e.g. after resize) but not in-use ones", () => {
    const pool = new RenderTargetPool(new FakeFactory());
    const oldSize = pool.acquire(desc(800, 600)) as FakeTarget;
    const live = pool.acquire(desc(800, 600)) as FakeTarget;
    pool.release(oldSize);

    pool.prune();

    expect(oldSize.disposed).toBe(true);
    expect(live.disposed).toBe(false);
    expect(pool.stats.idle).toBe(0);
  });

  it("dispose frees both idle and in-use targets", () => {
    const factory = new FakeFactory();
    const pool = new RenderTargetPool(factory);
    pool.acquire(desc(100, 100));
    const idle = pool.acquire(desc(100, 100));
    pool.release(idle);

    pool.dispose();

    expect(factory.created.every((t) => t.disposed)).toBe(true);
    expect(() => pool.acquire(desc(100, 100))).toThrow();
  });

  it("release is idempotent / ignores foreign targets", () => {
    const pool = new RenderTargetPool(new FakeFactory());
    const a = pool.acquire(desc(100, 100));
    pool.release(a);
    pool.release(a); // second release must not double-add
    expect(pool.stats.idle).toBe(1);
  });
});
