/**
 * ShaderBuilder: resolves includes and injects `#define`s to produce final
 * vertex/fragment sources ready for compilation.
 *
 * The subtlety this handles correctly: in GLSL ES 3.00 the `#version 300 es`
 * directive MUST be the very first line. Naively prepending defines would push
 * `#version` to line 2 and fail compilation. We detect the version directive
 * and splice defines immediately after it.
 */

import { ShaderChunkRegistry } from "./ShaderChunkRegistry.js";

export type DefineValue = string | number | boolean;

export interface ShaderSource {
  readonly vertex: string;
  readonly fragment: string;
  /** Compile-time constants. `true` -> bare `#define KEY`; `false` -> omitted. */
  readonly defines?: Record<string, DefineValue>;
}

export interface BuiltShader {
  readonly vertex: string;
  readonly fragment: string;
}

const VERSION_RE = /^[ \t]*#version[^\n]*\n/;

/** Turn a defines record into GLSL `#define` lines (booleans gate inclusion). */
export function formatDefines(defines: Record<string, DefineValue> | undefined): string {
  if (!defines) return "";
  const lines: string[] = [];
  for (const [key, value] of Object.entries(defines)) {
    if (value === false) continue; // disabled flag -> no define
    if (value === true) lines.push(`#define ${key}`);
    else lines.push(`#define ${key} ${value}`);
  }
  return lines.join("\n");
}

/** Inject a define block while preserving a leading `#version` directive. */
export function injectDefines(source: string, defines: Record<string, DefineValue> | undefined): string {
  const block = formatDefines(defines);
  if (block === "") return source;

  const version = VERSION_RE.exec(source);
  if (version) {
    const header = version[0];
    return header + block + "\n" + source.slice(header.length);
  }
  return block + "\n" + source;
}

/** Resolve includes and inject defines for both stages. */
export function buildShader(registry: ShaderChunkRegistry, source: ShaderSource): BuiltShader {
  return {
    vertex: injectDefines(registry.resolve(source.vertex), source.defines),
    fragment: injectDefines(registry.resolve(source.fragment), source.defines),
  };
}
