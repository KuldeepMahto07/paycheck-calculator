import { describe, expect, it } from "bun:test";
import { Uniforms } from "../Uniforms.js";

describe("Uniforms", () => {
  it("boxes initial values into { value } and reads them back", () => {
    const u = new Uniforms({ uTime: 0, uIntensity: 1.5 });
    expect(u.get("uTime")).toBe(0);
    expect(u.raw.uTime).toEqual({ value: 0 });
    expect(u.raw.uIntensity.value).toBe(1.5);
  });

  it("set updates the boxed value in place (stable identity)", () => {
    const u = new Uniforms({ uTime: 0 });
    const box = u.raw.uTime;
    u.set("uTime", 42);
    expect(u.get("uTime")).toBe(42);
    expect(u.raw.uTime).toBe(box); // same object reference (material keeps it)
    expect(box.value).toBe(42);
  });

  it("preserves the raw object identity across sets", () => {
    const u = new Uniforms({ a: 1, b: 2 });
    const raw = u.raw;
    u.set("a", 9);
    expect(u.raw).toBe(raw);
  });
});
