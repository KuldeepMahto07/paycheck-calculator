/**
 * Shader management public surface (Module 7 — framework-agnostic core).
 * The Three.js material binding lives in `*.three.ts`.
 */

export { ShaderChunkRegistry } from "./ShaderChunkRegistry.js";
export type { ResolveOptions } from "./ShaderChunkRegistry.js";
export { buildShader, injectDefines, formatDefines } from "./ShaderBuilder.js";
export type { ShaderSource, BuiltShader, DefineValue } from "./ShaderBuilder.js";
export { Uniforms } from "./Uniforms.js";
export type { UniformRecord, RawUniforms } from "./Uniforms.js";
