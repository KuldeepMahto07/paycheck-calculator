import { describe, expect, it } from "bun:test";
import { mulberry32, Random, xmur3 } from "../random.js";

describe("random", () => {
  it("is deterministic for a given numeric seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it("string seeds hash deterministically and reproduce sequences", () => {
    expect(xmur3("aether")).toBe(xmur3("aether"));
    const a = new Random("aether");
    const b = new Random("aether");
    expect(a.float()).toBe(b.float());
  });

  it("float stays within [0,1)", () => {
    const r = new Random(7);
    for (let i = 0; i < 10_000; i++) {
      const v = r.float();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("int is inclusive on both ends and within range", () => {
    const r = new Random(99);
    let sawMin = false;
    let sawMax = false;
    for (let i = 0; i < 5000; i++) {
      const v = r.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      if (v === 1) sawMin = true;
      if (v === 6) sawMax = true;
    }
    expect(sawMin && sawMax).toBe(true);
  });

  it("pick returns undefined for empty arrays, an element otherwise", () => {
    const r = new Random(1);
    expect(r.pick([])).toBeUndefined();
    const items = ["a", "b", "c"] as const;
    expect(items).toContain(r.pick(items)!);
  });

  it("shuffle is a permutation (preserves multiset)", () => {
    const r = new Random(2024);
    const original = Array.from({ length: 50 }, (_, i) => i);
    const shuffled = r.shuffle([...original]);
    expect([...shuffled].sort((x, y) => x - y)).toEqual(original);
  });

  it("gaussian has roughly zero mean over many samples", () => {
    const r = new Random(555);
    let sum = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) sum += r.gaussian();
    expect(Math.abs(sum / n)).toBeLessThan(0.05);
  });
});
