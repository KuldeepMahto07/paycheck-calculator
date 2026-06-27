import { describe, expect, it } from "bun:test";
import { buildShader, formatDefines, injectDefines } from "../ShaderBuilder.js";
import { ShaderChunkRegistry } from "../ShaderChunkRegistry.js";

describe("ShaderBuilder", () => {
  it("formats defines, gating booleans", () => {
    const block = formatDefines({ COUNT: 8, USE_FOG: true, USE_SHADOW: false, NAME: "x" });
    expect(block).toContain("#define COUNT 8");
    expect(block).toContain("#define USE_FOG");
    expect(block).toContain("#define NAME x");
    expect(block).not.toContain("USE_SHADOW"); // false -> omitted
  });

  it("injects defines AFTER a #version directive (must stay first line)", () => {
    const src = "#version 300 es\nprecision highp float;\n";
    const out = injectDefines(src, { A: 1 });
    const lines = out.split("\n");
    expect(lines[0]).toBe("#version 300 es"); // version preserved as line 0
    expect(lines[1]).toBe("#define A 1");
  });

  it("injects defines at the top when there is no #version", () => {
    const out = injectDefines("void main() {}", { A: 1 });
    expect(out.split("\n")[0]).toBe("#define A 1");
  });

  it("returns source unchanged when there are no defines", () => {
    expect(injectDefines("X", undefined)).toBe("X");
    expect(injectDefines("X", {})).toBe("X");
  });

  it("buildShader resolves includes and injects defines in both stages", () => {
    const reg = new ShaderChunkRegistry().register("lib", "float lib() { return 1.0; }");
    const built = buildShader(reg, {
      vertex: "#version 300 es\n#include <lib>\nvoid main(){}",
      fragment: "#version 300 es\n#include <lib>\nvoid main(){}",
      defines: { QUALITY: 2 },
    });
    for (const stage of [built.vertex, built.fragment]) {
      expect(stage.split("\n")[0]).toBe("#version 300 es");
      expect(stage).toContain("#define QUALITY 2");
      expect(stage).toContain("float lib()");
      expect(stage).not.toContain("#include");
    }
  });
});
