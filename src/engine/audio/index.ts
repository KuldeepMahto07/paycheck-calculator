/**
 * Audio public surface (Module 12).
 * The pure analyser is the engine's contract; AudioEngine is the browser-only
 * (`.web.ts`) WebAudio binding.
 */

export { FrequencyAnalyser, DEFAULT_BANDS } from "./AudioAnalyser.js";
export type {
  AudioAnalysis,
  BandDefinition,
  FrequencyAnalyserOptions,
} from "./AudioAnalyser.js";
export { AudioEngine } from "./AudioEngine.web.js";
export type { AudioEngineOptions } from "./AudioEngine.web.js";
export { AudioUniformBinder, resolveAudioValue } from "./bindings.js";
export type { AudioSource } from "./bindings.js";
