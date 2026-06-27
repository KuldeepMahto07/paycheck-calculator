/**
 * Render surface public surface (Module 3).
 *
 * The Three.js adapter is exported from its own `*.three.ts` module so that
 * importing the abstraction never pulls Three.js into a bundle that doesn't
 * need it (tree-shaking / SSR friendliness).
 */

export { RendererSurface } from "./RendererSurface.js";
export type {
  RendererSurfaceOptions,
  RendererSurfaceEvents,
  ResizePayload,
} from "./RendererSurface.js";
export { createElementResizeSource, attachContextLossHandlers } from "./dom.js";
export { RenderTargetPool } from "./RenderTargetPool.js";
export type { PoolStats } from "./RenderTargetPool.js";
export { RenderGraph } from "./RenderGraph.js";
export type { RenderPass, PassContext, RenderFrame } from "./RenderGraph.js";
export type {
  RenderBackend,
  ResizeSource,
  Size,
  RenderTarget,
  RenderTargetDescriptor,
  RenderTargetFactory,
} from "./types.js";
