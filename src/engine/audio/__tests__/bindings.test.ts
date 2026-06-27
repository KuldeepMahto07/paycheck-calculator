import { describe, expect, it } from "bun:test";
import { Uniforms } from "../../shaders/Uniforms.js";
import type { AudioAnalysis } from "../AudioAnalyser.js";
import { AudioUniformBinder, resolveAudioValue } from "../bindings.js";

const analysis = (over: Partial<AudioAnalysis> = {}): AudioAnalysis => ({
  bands: { bass: 0.8, mid: 0.3, treble: 0.1 },
  level: 0.4,
  beat: false,
  ...over,
});

describe("audio bindings", () => {
  it("resolveAudioValue reads level, beat, and bands", () => {
    const a = analysis({ beat: true });
    expect(resolveAudioValue(a, "level")).toBe(0.4);
    expect(resolveAudioValue(a, "beat")).toBe(1);
    expect(resolveAudioValue(a, "band:bass")).toBe(0.8);
    expect(resolveAudioValue(a, "band:nonexistent")).toBe(0);
  });

  it("binder writes mapped analysis values into uniforms each frame", () => {
    const uniforms = new Uniforms({ uPulse: 0, uGlow: 0, uBeat: 0 });
    const binder = new AudioUniformBinder(uniforms, {
      uPulse: "band:bass",
      uGlow: "level",
      uBeat: "beat",
    });

    binder.apply(analysis({ beat: true }));
    expect(uniforms.get("uPulse")).toBe(0.8);
    expect(uniforms.get("uGlow")).toBe(0.4);
    expect(uniforms.get("uBeat")).toBe(1);
  });

  it("updates on each apply (reflects changing audio)", () => {
    const uniforms = new Uniforms({ uPulse: 0 });
    const binder = new AudioUniformBinder(uniforms, { uPulse: "band:bass" });
    binder.apply(analysis({ bands: { bass: 0.2, mid: 0, treble: 0 } }));
    expect(uniforms.get("uPulse")).toBe(0.2);
    binder.apply(analysis({ bands: { bass: 0.9, mid: 0, treble: 0 } }));
    expect(uniforms.get("uPulse")).toBe(0.9);
  });

  it("preserves uniform object identity (material keeps the same reference)", () => {
    const uniforms = new Uniforms({ uPulse: 0 });
    const raw = uniforms.raw;
    new AudioUniformBinder(uniforms, { uPulse: "level" }).apply(analysis());
    expect(uniforms.raw).toBe(raw);
  });
});
