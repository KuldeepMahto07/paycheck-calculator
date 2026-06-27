import { describe, expect, it } from "bun:test";
import { defaultChunks } from "../chunks.js";
import { ShaderChunkRegistry } from "../ShaderChunkRegistry.js";

describe("ShaderChunkRegistry", () => {
  it("expands a simple include", () => {
    const r = new ShaderChunkRegistry().register("color", "vec3 c = vec3(1.0);");
    const out = r.resolve("#include <color>\nreturn c;");
    expect(out).toContain("vec3 c = vec3(1.0);");
    expect(out).toContain("return c;");
    expect(out).not.toContain("#include");
  });

  it("expands nested includes", () => {
    const r = new ShaderChunkRegistry()
      .register("a", "#include <b>\nA")
      .register("b", "B");
    const out = r.resolve("#include <a>");
    expect(out.replace(/\n+/g, " ").trim()).toBe("B A");
  });

  it("includes each chunk once by default (dedup)", () => {
    const r = new ShaderChunkRegistry().register("dep", "DEP");
    const out = r.resolve("#include <dep>\n#include <dep>");
    const occurrences = out.split("DEP").length - 1;
    expect(occurrences).toBe(1);
  });

  it("can emit duplicates when once=false", () => {
    const r = new ShaderChunkRegistry().register("dep", "DEP");
    const out = r.resolve("#include <dep>\n#include <dep>", { once: false });
    expect(out.split("DEP").length - 1).toBe(2);
  });

  it("throws a clear error for an unknown chunk", () => {
    const r = new ShaderChunkRegistry();
    expect(() => r.resolve("#include <missing>")).toThrow(/unknown chunk "missing"/);
  });

  it("detects include cycles instead of overflowing", () => {
    const r = new ShaderChunkRegistry()
      .register("a", "#include <b>")
      .register("b", "#include <a>");
    expect(() => r.resolve("#include <a>")).toThrow(/cycle detected: a -> b -> a/);
  });

  it("supports both <> and \"\" include syntaxes", () => {
    const r = new ShaderChunkRegistry().register("x", "X");
    expect(r.resolve('#include "x"')).toContain("X");
    expect(r.resolve("#include <x>")).toContain("X");
  });

  it("resolves the bundled default chunk pack (nested constants)", () => {
    const r = new ShaderChunkRegistry().registerMany(defaultChunks);
    const out = r.resolve("#include <aether/valuenoise>");
    expect(out).toContain("float valueNoise");
    expect(out).toContain("const float PI"); // pulled in via nested include
    expect(out).not.toContain("#include");
  });
});
