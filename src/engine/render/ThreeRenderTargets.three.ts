/**
 * Three.js adapters for the render-graph abstractions.
 *
 * Imports `three`; type-checks/runs only after `npm install` (excluded from the
 * offline check via `**/*.three.ts`). Maps our renderer-agnostic descriptors
 * onto concrete WebGLRenderTargets and a fullscreen-triangle post pass.
 */

import {
  type IUniform,
  HalfFloatType,
  LinearFilter,
  Mesh,
  type Scene,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RGBAFormat,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { PassContext, RenderPass } from "./RenderGraph.js";
import type { RenderTarget, RenderTargetDescriptor, RenderTargetFactory } from "./types.js";

let nextId = 1;

/** WebGLRenderTarget that satisfies our `RenderTarget` contract. */
export class ThreeRenderTarget implements RenderTarget {
  readonly id = nextId++;
  readonly rt: WebGLRenderTarget;

  constructor(descriptor: RenderTargetDescriptor) {
    const isHDR = (descriptor.format ?? "rgba8").includes("16f");
    this.rt = new WebGLRenderTarget(descriptor.width, descriptor.height, {
      format: RGBAFormat,
      type: isHDR ? HalfFloatType : UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: descriptor.depth ?? false,
      samples: descriptor.samples ?? 0,
    });
  }

  get width(): number {
    return this.rt.width;
  }

  get height(): number {
    return this.rt.height;
  }

  dispose(): void {
    this.rt.dispose();
  }
}

export class ThreeRenderTargetFactory implements RenderTargetFactory {
  create(descriptor: RenderTargetDescriptor): RenderTarget {
    return new ThreeRenderTarget(descriptor);
  }
}

/**
 * A minimal fullscreen post-processing pass. Renders `input` through a fragment
 * shader into `output` (or the screen). Uses a single fullscreen triangle (more
 * efficient than a quad: no diagonal overdraw, better cache locality).
 */
export class ThreeFullscreenPass implements RenderPass {
  enabled = true;

  private readonly renderer: WebGLRenderer;
  private readonly material: RawShaderMaterial;
  private readonly mesh: Mesh;
  private readonly scene: Scene;
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    public readonly name: string,
    fragmentShader: string,
    uniforms: Record<string, IUniform> = {},
    public order = 100,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.material = new RawShaderMaterial({
      glslVersion: "300 es",
      uniforms: { uTexture: { value: null }, uResolution: { value: [1, 1] }, ...uniforms },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
  }

  setSize(width: number, height: number): void {
    (this.material.uniforms.uResolution as IUniform).value = [width, height];
  }

  render(ctx: PassContext): void {
    const inputRt = ctx.input as ThreeRenderTarget;
    (this.material.uniforms.uTexture as IUniform).value = inputRt.rt.texture;

    this.scene.add(this.mesh);
    this.renderer.setRenderTarget(ctx.output ? (ctx.output as ThreeRenderTarget).rt : null);
    this.renderer.render(this.scene, this.camera);
    this.scene.remove(this.mesh);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

const FULLSCREEN_VERT = /* glsl */ `#version 300 es
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
