/**
 * RendererSurface: owns the canvas sizing contract for the whole app.
 *
 * Responsibilities (all backend-agnostic, hence testable headlessly):
 *  - Translate CSS-pixel layout size + device pixel ratio + a per-tier cap into
 *    an actual drawing-buffer resolution, and push it to the backend.
 *  - Enforce a pixel-ratio CAP. Uncapped DPR is the single biggest cause of
 *    GPU-bound jank on hi-DPI displays (a 3x phone renders 9x the pixels).
 *  - Support a dynamic `resolutionScale` in (0,1] so an adaptive-quality system
 *    can trade resolution for frame time without touching the rest of the app.
 *  - Track WebGL context loss/restore and broadcast it via a typed EventBus so
 *    dependent systems can pause/rebuild instead of rendering into a dead GL.
 */

import { EventBus } from "../core/EventBus.js";
import type { Disposable } from "../core/types.js";
import { clamp } from "../math/scalar.js";
import type { RenderBackend, ResizeSource } from "./types.js";

export interface ResizePayload {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly drawingBufferWidth: number;
  readonly drawingBufferHeight: number;
}

export interface RendererSurfaceEvents extends Record<string, unknown> {
  resize: ResizePayload;
  contextlost: void;
  contextrestored: void;
}

export interface RendererSurfaceOptions {
  readonly backend: RenderBackend;
  /** Upper bound on pixel ratio (typically QualitySettings.pixelRatio). */
  readonly maxPixelRatio?: number;
  /** Device pixel ratio; injectable for tests/SSR. Defaults to window DPR or 1. */
  readonly devicePixelRatio?: number;
  /** Dynamic resolution multiplier in (0,1]. Default 1. */
  readonly resolutionScale?: number;
}

const DEFAULT_MAX_PIXEL_RATIO = 2;

export class RendererSurface implements Disposable {
  readonly events = new EventBus<RendererSurfaceEvents>();

  private readonly backend: RenderBackend;
  private maxPixelRatio: number;
  private readonly dpr: number;
  private resolutionScale: number;

  private width = 0;
  private height = 0;
  private contextLost = false;
  private disposed = false;
  private detachResize: (() => void) | null = null;

  constructor(options: RendererSurfaceOptions) {
    this.backend = options.backend;
    this.maxPixelRatio = options.maxPixelRatio ?? DEFAULT_MAX_PIXEL_RATIO;
    this.dpr =
      options.devicePixelRatio ??
      (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    this.resolutionScale = clamp(options.resolutionScale ?? 1, 0.1, 1);
  }

  get canvas(): HTMLCanvasElement {
    return this.backend.canvas;
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  /** The pixel ratio currently applied to the drawing buffer. */
  get pixelRatio(): number {
    return clamp(this.dpr, 1, this.maxPixelRatio) * this.resolutionScale;
  }

  /** Last known CSS size. */
  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  /** Bind to a resize source; immediately applies the source's current size. */
  connectResize(source: ResizeSource): this {
    this.detachResize?.();
    this.detachResize = source.observe((s) => this.setSize(s.width, s.height));
    return this;
  }

  /** Manually set CSS size (used by connectResize, tests, or imperative code). */
  setSize(cssWidth: number, cssHeight: number): void {
    if (this.disposed) return;
    this.width = Math.max(0, cssWidth);
    this.height = Math.max(0, cssHeight);
    this.applyToBackend();
  }

  /** Adjust the per-tier pixel-ratio cap at runtime (e.g. quality change). */
  setMaxPixelRatio(value: number): void {
    this.maxPixelRatio = Math.max(0.5, value);
    this.applyToBackend();
  }

  /** Adjust dynamic resolution in (0,1]; cheap lever for adaptive quality. */
  setResolutionScale(scale: number): void {
    const next = clamp(scale, 0.1, 1);
    if (next === this.resolutionScale) return;
    this.resolutionScale = next;
    this.applyToBackend();
  }

  /** Called by the DOM binding (or tests) when the GL context is lost. */
  notifyContextLost(): void {
    if (this.contextLost) return;
    this.contextLost = true;
    this.events.emit("contextlost", undefined);
  }

  /** Called when the GL context is restored; consumers should rebuild GPU state. */
  notifyContextRestored(): void {
    if (!this.contextLost) return;
    this.contextLost = false;
    this.events.emit("contextrestored", undefined);
    // Re-apply size so the restored context gets a correctly sized buffer.
    this.applyToBackend();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detachResize?.();
    this.detachResize = null;
    this.events.clear();
    this.backend.dispose();
  }

  private applyToBackend(): void {
    if (this.width === 0 || this.height === 0 || this.contextLost) return;
    const pr = this.pixelRatio;
    this.backend.resize(this.width, this.height, pr);
    this.events.emit("resize", {
      width: this.width,
      height: this.height,
      pixelRatio: pr,
      drawingBufferWidth: Math.round(this.width * pr),
      drawingBufferHeight: Math.round(this.height * pr),
    });
  }
}
