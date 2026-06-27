/**
 * ShaderChunkRegistry: a tiny `#include` system for GLSL, modeled on the way
 * Three.js composes its built-in shader chunks — but standalone and testable.
 *
 * Why we need it:
 *  - Real shaders share code (noise, tone-mapping, packing helpers). Copy-paste
 *    across dozens of materials is unmaintainable and bloats bundles.
 *  - We register named chunks once and `#include <name>` them. Resolution is
 *    recursive, include-once (so a helper pulled in by three chunks is emitted
 *    a single time), errors clearly on a missing chunk, and detects cycles
 *    (A→B→A) instead of recursing until the stack overflows.
 *
 * Pure string processing — no GPU, no Three.js — so every edge case is unit-tested.
 */

const INCLUDE_RE = /^[ \t]*#include[ \t]+[<"]([A-Za-z0-9_./-]+)[">][ \t]*;?[ \t]*$/;

export interface ResolveOptions {
  /** Emit each chunk at most once (guard against duplicate definitions). Default true. */
  readonly once?: boolean;
}

export class ShaderChunkRegistry {
  private readonly chunks = new Map<string, string>();

  /** Register a named chunk. Overwrites an existing chunk of the same name. */
  register(name: string, source: string): this {
    this.chunks.set(name, source);
    return this;
  }

  /** Register many chunks at once. */
  registerMany(record: Record<string, string>): this {
    for (const [name, source] of Object.entries(record)) this.chunks.set(name, source);
    return this;
  }

  has(name: string): boolean {
    return this.chunks.has(name);
  }

  get(name: string): string | undefined {
    return this.chunks.get(name);
  }

  /**
   * Expand all `#include <name>` directives in `source` recursively.
   * @throws if a chunk is unknown or an include cycle is detected.
   */
  resolve(source: string, options: ResolveOptions = {}): string {
    const once = options.once ?? true;
    const emitted = new Set<string>();

    const expand = (src: string, stack: readonly string[]): string => {
      const lines = src.split("\n");
      const out: string[] = [];

      for (const line of lines) {
        const match = INCLUDE_RE.exec(line);
        if (!match) {
          out.push(line);
          continue;
        }

        const name = match[1] as string;
        const chunk = this.chunks.get(name);
        if (chunk === undefined) {
          const where = stack.length ? ` (included from ${stack.join(" -> ")})` : "";
          throw new Error(`ShaderChunkRegistry: unknown chunk "${name}"${where}`);
        }

        if (stack.includes(name)) {
          throw new Error(
            `ShaderChunkRegistry: include cycle detected: ${[...stack, name].join(" -> ")}`,
          );
        }

        if (once && emitted.has(name)) continue; // already emitted elsewhere
        emitted.add(name);

        out.push(expand(chunk, [...stack, name]));
      }

      return out.join("\n");
    };

    return expand(source, []);
  }
}
