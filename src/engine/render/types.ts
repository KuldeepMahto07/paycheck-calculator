/**
 * Render abstraction contracts.
 *
 * The engine never imports a concrete renderer (Three.js / WebGPU) directly.
 * Instead it depends on these interfaces (Dependency Inversion). A backend
 * adapter implements `RenderBackend`; the rest of the engine — including the
 * resize/pixel-ratio/context-loss logic in RendererSurface — is therefore pure
 * and unit-testable without a GPU or any installed renderer.
 */

import type { Disposable } from "../core/types.js";

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A concrete GPU backend (Three.js WebGLRenderer, WebGPU, a test fake, ...). */
export interface RenderBackend extends Disposable {
  /** The canvas the backend draws into. */
  readonly canvas: HTMLCanvasElement;
  /**
   * Resize the drawing buffer. `cssWidth/cssHeight` are layout pixels;
   * `pixelRatio` is the device-pixel multiplier to apply. The backend is
   * responsible for setting the actual drawing-buffer resolution.
   */
  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void;
}

/** A source of element-size changes (e.g. a ResizeObserver wrapper or a fake). */
export interface ResizeSource {
  /** Subscribe to size changes. Should emit once immediately with current size. */
  observe(callback: (size: Size) => void): () => void;
}


/**
 * Describes a render target (FBO) request. Kept renderer-agnostic; the concrete
 * backend maps `format`/`samples`/`depth` onto its own texture/renderbuffer.
 */
export interface RenderTargetDescriptor {
  readonly width: number;
  readonly height: number;
  /** Logical pixel format, e.g. "rgba8" | "rgba16f". Backend-interpreted. */
  readonly format?: string;
  /** MSAA sample count (0 = none). */
  readonly samples?: number;
  /** Whether a depth/stencil attachment is required. */
  readonly depth?: boolean;
}

/** A GPU render target handle. `dispose` must free the underlying GPU memory. */
export interface RenderTarget extends Disposable {
  readonly id: number;
  readonly width: number;
  readonly height: number;
}

/** Creates concrete render targets (Three.js WebGLRenderTarget, a fake, ...). */
export interface RenderTargetFactory {
  create(descriptor: RenderTargetDescriptor): RenderTarget;
}
