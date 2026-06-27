/**
 * Fake GPU resources for render-graph tests. A `FakeTarget` records its size and
 * disposal; `FakeFactory` counts creations. This lets us assert pooling, reuse,
 * and leak-freedom with no GPU.
 */

import type { PassContext, RenderPass } from "../RenderGraph.js";
import type { RenderTarget, RenderTargetDescriptor, RenderTargetFactory } from "../types.js";

let idCounter = 1;

export class FakeTarget implements RenderTarget {
  readonly id = idCounter++;
  disposed = false;
  constructor(
    readonly width: number,
    readonly height: number,
    readonly key: string,
  ) {}
  dispose(): void {
    this.disposed = true;
  }
}

export class FakeFactory implements RenderTargetFactory {
  created: FakeTarget[] = [];
  create(d: RenderTargetDescriptor): RenderTarget {
    const key = `${d.width}x${d.height}|${d.format ?? "rgba8"}`;
    const t = new FakeTarget(d.width, d.height, key);
    this.created.push(t);
    return t;
  }
}

/** A pass that records the input/output target ids it was handed, in order. */
export class RecordingPass implements RenderPass {
  enabled = true;
  readonly log: Array<{ inId: number; outId: number | null }> = [];
  sizes: Array<[number, number]> = [];
  disposed = false;

  constructor(
    readonly name: string,
    public order: number,
  ) {}

  setSize(width: number, height: number): void {
    this.sizes.push([width, height]);
  }

  render(ctx: PassContext): void {
    this.log.push({ inId: ctx.input.id, outId: ctx.output ? ctx.output.id : null });
  }

  dispose(): void {
    this.disposed = true;
  }
}
