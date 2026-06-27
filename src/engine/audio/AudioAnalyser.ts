/**
 * FrequencyAnalyser: turns a raw FFT magnitude spectrum into smooth,
 * visual-ready signals (per-band levels, overall energy, beat pulses).
 *
 * Why pure: the AnalyserNode just hands us a Uint8Array of bin magnitudes. All
 * the "feel" — mapping bins to musical bands, asymmetric attack/decay smoothing
 * (snap up on a hit, ease down gently, which is what reads well visually), and
 * beat detection against a rolling baseline — is plain math. Keeping it free of
 * WebAudio means we can feed synthetic spectra and unit-test every behavior.
 */

import { damp } from "../math/damp.js";
import { saturate } from "../math/scalar.js";

export interface BandDefinition {
  readonly name: string;
  readonly fromHz: number;
  readonly toHz: number;
}

export const DEFAULT_BANDS: readonly BandDefinition[] = [
  { name: "bass", fromHz: 20, toHz: 250 },
  { name: "lowMid", fromHz: 250, toHz: 1000 },
  { name: "mid", fromHz: 1000, toHz: 4000 },
  { name: "treble", fromHz: 4000, toHz: 16000 },
];

export interface AudioAnalysis {
  /** Smoothed level per band in [0,1]. */
  readonly bands: Record<string, number>;
  /** Mean smoothed level across all bands in [0,1]. */
  readonly level: number;
  /** True on the frame a beat is detected. */
  readonly beat: boolean;
}

export interface FrequencyAnalyserOptions {
  readonly sampleRate?: number;
  readonly bands?: readonly BandDefinition[];
  /** Damping rate while a level is RISING (fast). Default 30. */
  readonly attack?: number;
  /** Damping rate while a level is FALLING (slow). Default 6. */
  readonly decay?: number;
  /** Beat fires when the band exceeds baseline * this. Default 1.4. */
  readonly beatSensitivity?: number;
  /** Minimum seconds between beats. Default 0.25 (~240 BPM ceiling). */
  readonly beatCooldown?: number;
  /** Band used for beat detection. Default "bass". */
  readonly beatBand?: string;
  /** Floor below which beats are ignored (silence). Default 0.15. */
  readonly beatFloor?: number;
}

export class FrequencyAnalyser {
  private readonly sampleRate: number;
  private readonly bands: readonly BandDefinition[];
  private readonly attack: number;
  private readonly decay: number;
  private readonly beatSensitivity: number;
  private readonly beatCooldown: number;
  private readonly beatBand: string;
  private readonly beatFloor: number;

  private readonly smoothed = new Map<string, number>();
  private baseline = 0;
  private baselineInit = false;
  private timeSinceBeat = Number.POSITIVE_INFINITY;

  constructor(options: FrequencyAnalyserOptions = {}) {
    this.sampleRate = options.sampleRate ?? 44100;
    this.bands = options.bands ?? DEFAULT_BANDS;
    this.attack = options.attack ?? 30;
    this.decay = options.decay ?? 6;
    this.beatSensitivity = options.beatSensitivity ?? 1.4;
    this.beatCooldown = options.beatCooldown ?? 0.25;
    this.beatBand = options.beatBand ?? "bass";
    this.beatFloor = options.beatFloor ?? 0.15;
    for (const band of this.bands) this.smoothed.set(band.name, 0);
  }

  /**
   * Analyse one spectrum frame.
   * @param freqData byte FFT magnitudes (0..255), length = fftSize/2
   * @param dt seconds since the previous call (for frame-rate-independent smoothing)
   */
  analyse(freqData: ArrayLike<number>, dt: number): AudioAnalysis {
    const binCount = freqData.length;
    // Nyquist is sampleRate/2 spread across `binCount` bins.
    const hzPerBin = binCount > 0 ? this.sampleRate / 2 / binCount : 0;

    const bands: Record<string, number> = {};
    let sum = 0;
    let rawBeatBand = 0;

    for (const band of this.bands) {
      const raw = this.bandAverage(freqData, band, hzPerBin);
      const prev = this.smoothed.get(band.name) ?? 0;
      // Asymmetric smoothing: rising uses the fast attack rate, falling the
      // slow decay rate — gives a punchy-but-smooth audio-reactive feel.
      const lambda = raw > prev ? this.attack : this.decay;
      const next = damp(prev, raw, lambda, dt);
      this.smoothed.set(band.name, next);
      bands[band.name] = next;
      sum += next;
      if (band.name === this.beatBand) rawBeatBand = raw;
    }

    const level = this.bands.length > 0 ? sum / this.bands.length : 0;
    const beat = this.detectBeat(rawBeatBand, dt);

    return { bands, level, beat };
  }

  /** Current smoothed level for a band (0 if unknown). */
  getBand(name: string): number {
    return this.smoothed.get(name) ?? 0;
  }

  private bandAverage(data: ArrayLike<number>, band: BandDefinition, hzPerBin: number): number {
    if (hzPerBin === 0) return 0;
    const last = data.length - 1;
    const fromBin = Math.min(last, Math.max(0, Math.floor(band.fromHz / hzPerBin)));
    const toBin = Math.min(last, Math.max(fromBin, Math.ceil(band.toHz / hzPerBin)));

    let total = 0;
    let n = 0;
    for (let i = fromBin; i <= toBin; i++) {
      total += data[i] ?? 0;
      n += 1;
    }
    return n === 0 ? 0 : saturate(total / n / 255);
  }

  private detectBeat(rawBeatBand: number, dt: number): boolean {
    if (!this.baselineInit) {
      this.baseline = rawBeatBand;
      this.baselineInit = true;
    }

    this.timeSinceBeat += dt;
    let beat = false;
    if (
      rawBeatBand > this.beatFloor &&
      rawBeatBand > this.baseline * this.beatSensitivity &&
      this.timeSinceBeat >= this.beatCooldown
    ) {
      beat = true;
      this.timeSinceBeat = 0;
    }

    // Slowly track the moving baseline (energy running average).
    this.baseline = damp(this.baseline, rawBeatBand, 3, dt);
    return beat;
  }
}
