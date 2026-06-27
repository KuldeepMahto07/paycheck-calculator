/**
 * Three.js implementation of `RenderBackend`.
 *
 * NOTE: This file imports `three` and therefore only type-checks/runs after
 * `npm install` on your machine. It is intentionally the ONLY place the engine
 * touches Three.js for rendering surface concerns, so swapping to a WebGPU
 * backend later means writing one more adapter — nothing else changes.
 *
 * Excluded from the offline type-check via the `**/*.three.ts` glob.
 */

import {
  type Camera,
  type Scene,
  WebGLRenderer,
  type WebGLRendererParameters,
} from "three";
import type { RenderBackend } from "./types.js";

export interface ThreeRenderBackendOptions {
  /** Existing canvas to render into; one is created if omitted. */
  readonly canvas?: HTMLCanvasElement;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
  /** "high-performance" requests the discrete GPU on dual-GPU laptops. */
  readonly powerPreference?: WebGLRendererParameters["powerPreference"];
  /** Preserve drawing buffer (needed for screenshots; costs perf). Default false. */
  readonly preserveDrawingBuffer?: boolean;
}

export class ThreeRenderBackend implements RenderBackend {
  readonly renderer: WebGLRenderer;

  constructor(options: ThreeRenderBackendOptions = {}) {
    this.renderer = new WebGLRenderer({
      antialias: options.antialias ?? false,
      alpha: options.alpha ?? false,
      powerPreference: options.powerPreference ?? "high-performance",
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      ...(options.canvas ? { canvas: options.canvas } : {}),
    });
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    // setPixelRatio first, then setSize(w, h, updateStyle=false): we manage CSS
    // layout via the container, so we must not let the renderer overwrite styles.
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(cssWidth, cssHeight, false);
  }

  /** Draw a scene with a camera. Kept here so callers never touch the renderer. */
  render(scene: Scene, camera: Camera): void {
    this.renderer.render(scene, camera);
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
