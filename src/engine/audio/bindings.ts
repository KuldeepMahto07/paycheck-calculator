/**
 * Audio→uniform binding: maps an AudioAnalysis onto shader uniforms each frame,
 * so a band/level/beat can drive (say) particle size or bloom intensity with no
 * glue code at the call site.
 *
 * Pure (operates on the renderer-agnostic Uniforms store), hence unit-testable.
 */

import type { Uniforms, UniformRecord } from "../shaders/Uniforms.js";
import type { AudioAnalysis } from "./AudioAnalyser.js";

/** What an analysis value to read: overall level, a beat pulse, or a band. */
export type AudioSource = "level" | "beat" | `band:${string}`;

/** Keys of T whose values are numbers (the only ones audio can drive). */
type NumericKeys<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];

export function resolveAudioValue(analysis: AudioAnalysis, source: AudioSource): number {
  if (source === "level") return analysis.level;
  if (source === "beat") return analysis.beat ? 1 : 0;
  const band = source.slice("band:".length);
  return analysis.bands[band] ?? 0;
}

/**
 * Binds named uniforms to audio sources. Call `apply(analysis)` each frame.
 */
export class AudioUniformBinder<T extends UniformRecord> {
  private readonly entries: Array<[keyof T, AudioSource]>;

  constructor(
    private readonly uniforms: Uniforms<T>,
    map: Partial<Record<NumericKeys<T>, AudioSource>>,
  ) {
    this.entries = Object.entries(map) as Array<[keyof T, AudioSource]>;
  }

  apply(analysis: AudioAnalysis): void {
    // Uniforms<T>.set is typed per-key; we only ever target numeric keys, so a
    // single localized cast to a number-valued view keeps the call site clean.
    const sink = this.uniforms as unknown as Uniforms<Record<string, number>>;
    for (const [key, source] of this.entries) {
      sink.set(key as string, resolveAudioValue(analysis, source));
    }
  }
}
