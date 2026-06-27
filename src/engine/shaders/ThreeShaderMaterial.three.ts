/**
 * Three.js binding for the shader system. Imports `three`; type-checks/runs only
 * after `npm install` (excluded via `**/*.three.ts`). Resolves includes/defines
 * with the registry, then constructs a RawShaderMaterial wired to our Uniforms.
 */

import { type IUniform, RawShaderMaterial } from "three";
import { buildShader, type ShaderSource } from "./ShaderBuilder.js";
import type { ShaderChunkRegistry } from "./ShaderChunkRegistry.js";
import type { RawUniforms, UniformRecord } from "./Uniforms.js";
import { Uniforms } from "./Uniforms.js";

export interface ThreeMaterialOptions<T extends UniformRecord> extends ShaderSource {
  readonly uniforms: Uniforms<T>;
  readonly transparent?: boolean;
  readonly depthTest?: boolean;
  readonly depthWrite?: boolean;
}

export function createRawShaderMaterial<T extends UniformRecord>(
  registry: ShaderChunkRegistry,
  options: ThreeMaterialOptions<T>,
): RawShaderMaterial {
  const built = buildShader(registry, options);
  return new RawShaderMaterial({
    glslVersion: "300 es",
    vertexShader: built.vertex,
    fragmentShader: built.fragment,
    // Our RawUniforms<T> is structurally Three's `{ [k]: { value } }`.
    uniforms: options.uniforms.raw as RawUniforms<T> as Record<string, IUniform>,
    transparent: options.transparent ?? false,
    depthTest: options.depthTest ?? true,
    depthWrite: options.depthWrite ?? true,
  });
}
