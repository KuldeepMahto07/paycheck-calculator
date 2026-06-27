import { describe, expect, it } from "bun:test";
import { FrequencyAnalyser } from "../AudioAnalyser.js";

const SAMPLE_RATE = 44100;
const LEN = 1024; // fftSize 2048 -> 1024 bins

/** Build a spectrum with the given Hz range filled to `value` (0..1). */
function spectrum(ranges: Array<{ fromHz: number; toHz: number; value: number }>): Uint8Array {
  const data = new Uint8Array(LEN);
  const hzPerBin = SAMPLE_RATE / 2 / LEN;
  for (const r of ranges) {
    const from = Math.floor(r.fromHz / hzPerBin);
    const to = Math.min(LEN - 1, Math.ceil(r.toHz / hzPerBin));
    for (let i = from; i <= to; i++) data[i] = Math.round(r.value * 255);
  }
  return data;
}

describe("FrequencyAnalyser", () => {
  it("routes energy to the correct band", () => {
    const fa = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE });
    const bassHeavy = spectrum([{ fromHz: 20, toHz: 250, value: 1 }]);
    for (let i = 0; i < 120; i++) fa.analyse(bassHeavy, 1 / 60);
    expect(fa.getBand("bass")).toBeGreaterThan(0.8);
    expect(fa.getBand("treble")).toBeLessThan(0.05);

    const fa2 = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE });
    const trebleHeavy = spectrum([{ fromHz: 4000, toHz: 16000, value: 1 }]);
    for (let i = 0; i < 120; i++) fa2.analyse(trebleHeavy, 1 / 60);
    expect(fa2.getBand("treble")).toBeGreaterThan(0.8);
    expect(fa2.getBand("bass")).toBeLessThan(0.05);
  });

  it("rises faster than it falls (asymmetric attack/decay)", () => {
    const fa = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE, attack: 30, decay: 6 });
    const full = spectrum([{ fromHz: 20, toHz: 250, value: 1 }]);
    const silent = new Uint8Array(LEN);

    fa.analyse(full, 1 / 60);
    const afterRise = fa.getBand("bass");
    fa.analyse(silent, 1 / 60);
    const afterFall = fa.getBand("bass");

    const rise = afterRise - 0;
    const fall = afterRise - afterFall;
    expect(rise).toBeGreaterThan(fall); // attack steeper than decay
  });

  it("keeps level within [0,1]", () => {
    const fa = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE });
    const loud = spectrum([{ fromHz: 20, toHz: 16000, value: 1 }]);
    let result = fa.analyse(loud, 1 / 60);
    for (let i = 0; i < 60; i++) result = fa.analyse(loud, 1 / 60);
    expect(result.level).toBeGreaterThanOrEqual(0);
    expect(result.level).toBeLessThanOrEqual(1);
  });

  it("detects a beat on a bass spike above the rolling baseline", () => {
    const fa = new FrequencyAnalyser({
      sampleRate: SAMPLE_RATE,
      beatCooldown: 0.25,
      beatSensitivity: 1.4,
    });
    const quiet = spectrum([{ fromHz: 20, toHz: 250, value: 0.2 }]);
    const spike = spectrum([{ fromHz: 20, toHz: 250, value: 0.95 }]);

    // Establish a low baseline.
    for (let i = 0; i < 40; i++) fa.analyse(quiet, 1 / 60);

    const onSpike = fa.analyse(spike, 1 / 60);
    expect(onSpike.beat).toBe(true);

    // A second spike immediately after must be suppressed by the cooldown.
    const immediate = fa.analyse(spike, 1 / 60);
    expect(immediate.beat).toBe(false);
  });

  it("respects the silence floor (no beats in near-silence)", () => {
    const fa = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE, beatFloor: 0.15 });
    const nearSilent = spectrum([{ fromHz: 20, toHz: 250, value: 0.05 }]);
    let beats = 0;
    for (let i = 0; i < 120; i++) if (fa.analyse(nearSilent, 1 / 60).beat) beats += 1;
    expect(beats).toBe(0);
  });

  it("returns a level of 0 for an empty spectrum", () => {
    const fa = new FrequencyAnalyser({ sampleRate: SAMPLE_RATE });
    const result = fa.analyse(new Uint8Array(0), 1 / 60);
    expect(result.level).toBe(0);
  });
});
