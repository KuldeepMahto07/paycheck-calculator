/**
 * Three.js render adapter for the CPU ParticleSystem.
 *
 * Imports `three`; type-checks/runs only after `npm install` (excluded via
 * `**/*.three.ts`). Points a BufferAttribute directly at the system's
 * `positions` Float32Array — no copy — and flags it for re-upload each frame.
 *
 * For very large counts (>~500k) the simulation should move fully onto the GPU
 * (GPGPU: positions in a float texture, integrated in a fragment shader, ping-
 * ponged via the Module 5 RenderGraph). This adapter is the CPU-sim bridge and
 * the integration seam where that GPGPU backend would slot in unchanged for
 * consumers, because both expose the same `positions` buffer contract.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type IUniform,
  Points,
  RawShaderMaterial,
} from "three";
import type { ParticleSystem } from "./ParticleSystem.js";

export interface PointsFieldOptions {
  readonly size?: number;
  readonly color?: readonly [number, number, number];
  readonly uniforms?: Record<string, IUniform>;
}

export class ThreePointsField {
  readonly points: Points;
  private readonly geometry: BufferGeometry;
  private readonly positionAttr: BufferAttribute;

  constructor(
    private readonly system: ParticleSystem,
    options: PointsFieldOptions = {},
  ) {
    this.geometry = new BufferGeometry();
    // Zero-copy: the attribute shares the simulation's Float32Array.
    this.positionAttr = new BufferAttribute(system.positions, 3);
    this.positionAttr.setUsage(35048 /* DynamicDrawUsage */);
    this.geometry.setAttribute("position", this.positionAttr);
    // Also expose age/life for size/alpha-over-life in the shader.
    this.geometry.setAttribute("aAge", new BufferAttribute(system.ages, 1));
    this.geometry.setAttribute("aLife", new BufferAttribute(system.lifetimes, 1));

    const material = new RawShaderMaterial({
      glslVersion: "300 es",
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uSize: { value: options.size ?? 2 },
        uColor: { value: options.color ?? [1, 1, 1] },
        ...options.uniforms,
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
    });

    this.points = new Points(this.geometry, material);
    this.points.frustumCulled = false;
  }

  /** Advance the simulation and flag GPU buffers for re-upload. */
  update(dt: number): void {
    this.system.update(dt);
    this.positionAttr.needsUpdate = true;
    (this.geometry.getAttribute("aAge") as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    (this.points.material as RawShaderMaterial).dispose();
  }
}

const VERT = /* glsl */ `#version 300 es
in vec3 position;
in float aAge;
in float aLife;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uSize;
out float vLifeT;
void main() {
  vLifeT = clamp(aAge / max(aLife, 1e-4), 0.0, 1.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * (1.0 - vLifeT) * (300.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uColor;
in float vLifeT;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float mask = smoothstep(0.5, 0.0, length(d));
  float alpha = mask * (1.0 - vLifeT);
  fragColor = vec4(uColor * alpha, alpha);
}`;
