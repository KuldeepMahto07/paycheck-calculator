/**
 * BloomPass: a self-contained bloom post pass implementing the renderer-agnostic
 * RenderPass contract. Imports `three`; runs after `npm install` (excluded via
 * `**/*.three.ts`).
 *
 * Pipeline: bright-pass (threshold) -> separable Gaussian blur (H then V at half
 * resolution for speed) -> additive combine with the original. It manages its
 * own half-res targets (allocated in setSize) so it slots into the RenderGraph
 * as a single pass regardless of the graph's 2-buffer ping-pong.
 */

import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  type Texture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import type { PassContext, RenderPass } from "./RenderGraph.js";
import type { RenderTarget } from "./types.js";

interface ThreeRT extends RenderTarget {
  readonly rt: WebGLRenderTarget;
}

export interface BloomOptions {
  readonly threshold?: number;
  readonly intensity?: number;
  readonly radius?: number;
  readonly order?: number;
}

export class BloomPass implements RenderPass {
  readonly name = "bloom";
  enabled = true;
  order: number;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh;

  private readonly bright: RawShaderMaterial;
  private readonly blur: RawShaderMaterial;
  private readonly combine: RawShaderMaterial;

  private rtA: WebGLRenderTarget | null = null;
  private rtB: WebGLRenderTarget | null = null;

  constructor(renderer: WebGLRenderer, options: BloomOptions = {}) {
    this.renderer = renderer;
    this.order = options.order ?? 550;

    this.bright = this.makeMaterial(BRIGHT_FRAG, {
      uTexture: { value: null as Texture | null },
      uThreshold: { value: options.threshold ?? 0.8 },
    });
    this.blur = this.makeMaterial(BLUR_FRAG, {
      uTexture: { value: null as Texture | null },
      uDirection: { value: [1, 0] },
      uRadius: { value: options.radius ?? 1 },
      uResolution: { value: [1, 1] },
    });
    this.combine = this.makeMaterial(COMBINE_FRAG, {
      uBase: { value: null as Texture | null },
      uBloom: { value: null as Texture | null },
      uIntensity: { value: options.intensity ?? 0.9 },
    });

    this.quad = new Mesh(new PlaneGeometry(2, 2), this.bright);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width / 2)); // half-res bloom
    const h = Math.max(1, Math.floor(height / 2));
    this.disposeTargets();
    this.rtA = this.makeTarget(w, h);
    this.rtB = this.makeTarget(w, h);
    (this.blur.uniforms.uResolution as { value: number[] }).value = [w, h];
  }

  render(ctx: PassContext): void {
    if (!this.rtA || !this.rtB) this.setSize(ctx.width, ctx.height);
    const a = this.rtA as WebGLRenderTarget;
    const b = this.rtB as WebGLRenderTarget;
    const inputTex = (ctx.input as ThreeRT).rt.texture;

    // 1) Bright-pass: input -> A
    this.quad.material = this.bright;
    (this.bright.uniforms.uTexture as { value: Texture | null }).value = inputTex;
    this.draw(a);

    // 2) Blur horizontal: A -> B
    this.quad.material = this.blur;
    (this.blur.uniforms.uTexture as { value: Texture | null }).value = a.texture;
    (this.blur.uniforms.uDirection as { value: number[] }).value = [1, 0];
    this.draw(b);

    // 3) Blur vertical: B -> A
    (this.blur.uniforms.uTexture as { value: Texture | null }).value = b.texture;
    (this.blur.uniforms.uDirection as { value: number[] }).value = [0, 1];
    this.draw(a);

    // 4) Combine base + bloom -> output (or screen)
    this.quad.material = this.combine;
    (this.combine.uniforms.uBase as { value: Texture | null }).value = inputTex;
    (this.combine.uniforms.uBloom as { value: Texture | null }).value = a.texture;
    this.draw(ctx.output ? (ctx.output as ThreeRT).rt : null);
  }

  dispose(): void {
    this.disposeTargets();
    this.quad.geometry.dispose();
    this.bright.dispose();
    this.blur.dispose();
    this.combine.dispose();
  }

  private draw(target: WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  private makeMaterial(fragmentShader: string, uniforms: Record<string, unknown>): RawShaderMaterial {
    return new RawShaderMaterial({
      glslVersion: "300 es",
      vertexShader: VERT,
      fragmentShader,
      uniforms: uniforms as RawShaderMaterial["uniforms"],
      depthTest: false,
      depthWrite: false,
    });
  }

  private makeTarget(w: number, h: number): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, {
      format: RGBAFormat,
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
  }

  private disposeTargets(): void {
    this.rtA?.dispose();
    this.rtB?.dispose();
    this.rtA = null;
    this.rtB = null;
  }
}

const VERT = /* glsl */ `#version 300 es
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTexture; uniform float uThreshold;
void main() {
  vec3 c = texture(uTexture, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  o = vec4(c * step(uThreshold, l), 1.0);
}`;

const BLUR_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTexture; uniform vec2 uDirection; uniform float uRadius; uniform vec2 uResolution;
void main() {
  vec2 texel = uDirection / uResolution * uRadius;
  vec3 sum = texture(uTexture, vUv).rgb * 0.227027;
  sum += texture(uTexture, vUv + texel * 1.3846).rgb * 0.316216;
  sum += texture(uTexture, vUv - texel * 1.3846).rgb * 0.316216;
  sum += texture(uTexture, vUv + texel * 3.2308).rgb * 0.070270;
  sum += texture(uTexture, vUv - texel * 3.2308).rgb * 0.070270;
  o = vec4(sum, 1.0);
}`;

const COMBINE_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uBase; uniform sampler2D uBloom; uniform float uIntensity;
void main() {
  vec3 base = texture(uBase, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb;
  o = vec4(base + bloom * uIntensity, 1.0);
}`;
