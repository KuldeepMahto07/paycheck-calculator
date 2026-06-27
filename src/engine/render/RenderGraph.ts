/**
 * RenderGraph: ordered post-processing pass chain with automatic ping-pong.
 *
 * The scene is rendered into a color target; the graph then runs each enabled
 * pass in `order`, ping-ponging between two pooled scratch targets so a pass
 * never reads and writes the same texture (illegal in WebGL). The final pass
 * writes to the screen (output `null`).
 *
 * Renderer-agnostic: the graph only orchestrates which target each pass reads
 * from / writes to and pulls scratch buffers from the pool. Concrete passes
 * (blur, bloom, tone-map) implement `RenderPass` in `*.three.ts`. This lets us
 * unit-test the scheduling and ping-pong wiring without a GPU.
 */

import type { Disposable } from "../core/types.js";
import type { RenderTargetPool } from "./RenderTargetPool.js";
import type { RenderTarget } from "./types.js";

export interface PassContext {
  /** Color input to read (the scene for the first pass, else previous output). */
  readonly input: RenderTarget;
  /** Where to render: a scratch target, or `null` to render to the screen. */
  readonly output: RenderTarget | null;
  readonly width: number;
  readonly height: number;
  readonly frame: number;
}

export interface RenderPass extends Disposable {
  readonly name: string;
  /** Disabled passes are skipped entirely (no cost). */
  enabled: boolean;
  /** Lower runs earlier. */
  order: number;
  /** Optional resize hook (reallocate internal buffers, update uniforms). */
  setSize?(width: number, height: number): void;
  render(ctx: PassContext): void;
}

export interface RenderFrame {
  /** The rendered scene color to post-process. */
  readonly sceneColor: RenderTarget;
  readonly width: number;
  readonly height: number;
  readonly frame: number;
  /** Descriptor format for scratch targets. Default "rgba16f" for HDR post. */
  readonly format?: string;
}

export class RenderGraph implements Disposable {
  private readonly pool: RenderTargetPool;
  private readonly passes: RenderPass[] = [];
  private width = 0;
  private height = 0;
  private disposed = false;

  constructor(pool: RenderTargetPool) {
    this.pool = pool;
  }

  /** Add a pass and keep the chain sorted by `order`. */
  add(pass: RenderPass): this {
    this.passes.push(pass);
    this.passes.sort((a, b) => a.order - b.order);
    if (this.width > 0 && this.height > 0) pass.setSize?.(this.width, this.height);
    return this;
  }

  remove(name: string): void {
    const i = this.passes.findIndex((p) => p.name === name);
    if (i !== -1) this.passes.splice(i, 1);
  }

  get(name: string): RenderPass | undefined {
    return this.passes.find((p) => p.name === name);
  }

  setEnabled(name: string, enabled: boolean): void {
    const pass = this.get(name);
    if (pass) pass.enabled = enabled;
  }

  /** Currently-enabled passes in execution order. */
  get activePasses(): readonly RenderPass[] {
    return this.passes.filter((p) => p.enabled);
  }

  /** Propagate a resize to every pass and drop now-stale pooled targets. */
  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    for (const pass of this.passes) pass.setSize?.(width, height);
    this.pool.prune(); // old-size scratch targets are obsolete
  }

  /**
   * Execute the chain. With no enabled passes this is a no-op (the caller's
   * sceneColor is already the result). Returns nothing; the final pass renders
   * to the screen.
   */
  render(frame: RenderFrame): void {
    if (this.disposed) return;
    const active = this.activePasses;
    if (active.length === 0) return;

    const format = frame.format ?? "rgba16f";
    // Two scratch buffers are sufficient for a linear ping-pong chain.
    const bufferA = this.pool.acquire({ width: frame.width, height: frame.height, format });
    const bufferB =
      active.length > 1
        ? this.pool.acquire({ width: frame.width, height: frame.height, format })
        : null;

    try {
      let input: RenderTarget = frame.sceneColor;
      let writeToA = true;

      for (let i = 0; i < active.length; i++) {
        const pass = active[i];
        if (pass === undefined) continue;
        const isLast = i === active.length - 1;
        const output: RenderTarget | null = isLast ? null : writeToA ? bufferA : (bufferB ?? bufferA);

        pass.render({
          input,
          output,
          width: frame.width,
          height: frame.height,
          frame: frame.frame,
        });

        if (!isLast && output !== null) {
          input = output;
          writeToA = !writeToA;
        }
      }
    } finally {
      this.pool.release(bufferA);
      if (bufferB) this.pool.release(bufferB);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const pass of this.passes) pass.dispose();
    this.passes.length = 0;
  }
}
