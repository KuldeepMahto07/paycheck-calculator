/**
 * AudioEngine: WebAudio wrapper that feeds the pure FrequencyAnalyser.
 *
 * Uses only standard WebAudio/DOM types, so it type-checks offline, but it
 * instantiates an AudioContext and therefore runs only in a browser (after a
 * user gesture — autoplay policies require `resume()` from an interaction).
 *
 * Naming: `.web.ts` marks it browser-runtime-only (analogous to `.three.ts`).
 */

import type { Disposable } from "../core/types.js";
import {
  type AudioAnalysis,
  type BandDefinition,
  FrequencyAnalyser,
} from "./AudioAnalyser.js";

interface WebkitWindow {
  webkitAudioContext?: typeof AudioContext;
}

export interface AudioEngineOptions {
  readonly fftSize?: number;
  readonly bands?: readonly BandDefinition[];
  /** AnalyserNode internal smoothing in [0,1]. Default 0.6. */
  readonly smoothingTimeConstant?: number;
  readonly attack?: number;
  readonly decay?: number;
}

export class AudioEngine implements Disposable {
  private context: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(0);

  private readonly analyser: FrequencyAnalyser;
  private readonly fftSize: number;
  private readonly smoothingTimeConstant: number;

  private lastAnalysis: AudioAnalysis = { bands: {}, level: 0, beat: false };

  constructor(options: AudioEngineOptions = {}) {
    this.fftSize = options.fftSize ?? 2048;
    this.smoothingTimeConstant = options.smoothingTimeConstant ?? 0.6;
    this.analyser = new FrequencyAnalyser({
      sampleRate: 44100,
      ...(options.bands ? { bands: options.bands } : {}),
      ...(options.attack !== undefined ? { attack: options.attack } : {}),
      ...(options.decay !== undefined ? { decay: options.decay } : {}),
    });
  }

  /** Create/resume the AudioContext. Must be called from a user gesture. */
  async init(): Promise<void> {
    if (!this.context) {
      const Ctor = window.AudioContext ?? (window as unknown as WebkitWindow).webkitAudioContext;
      if (!Ctor) throw new Error("WebAudio is not supported in this environment");
      this.context = new Ctor();

      this.analyserNode = this.context.createAnalyser();
      this.analyserNode.fftSize = this.fftSize;
      this.analyserNode.smoothingTimeConstant = this.smoothingTimeConstant;
      this.freqData = new Uint8Array(this.analyserNode.frequencyBinCount);

      this.gainNode = this.context.createGain();
      this.analyserNode.connect(this.gainNode).connect(this.context.destination);
    }
    if (this.context.state === "suspended") await this.context.resume();
  }

  /** Fetch, decode, and start looping a track through the analyser. */
  async play(url: string, { loop = true, volume = 1 } = {}): Promise<void> {
    await this.init();
    const ctx = this.context as AudioContext;
    const response = await fetch(url);
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());

    this.stopSource();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.connect(this.analyserNode as AnalyserNode);
    (this.gainNode as GainNode).gain.value = volume;
    source.start(0);
    this.sourceNode = source;
  }

  /** Sample the spectrum and return reactive levels. Call once per frame. */
  update(dt: number): AudioAnalysis {
    if (!this.analyserNode) return this.lastAnalysis;
    this.analyserNode.getByteFrequencyData(this.freqData);
    this.lastAnalysis = this.analyser.analyse(this.freqData, dt);
    return this.lastAnalysis;
  }

  get analysis(): AudioAnalysis {
    return this.lastAnalysis;
  }

  setVolume(volume: number): void {
    if (this.gainNode) this.gainNode.gain.value = volume;
  }

  private stopSource(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
      } catch {
        /* already stopped */
      }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
  }

  dispose(): void {
    this.stopSource();
    this.analyserNode?.disconnect();
    this.gainNode?.disconnect();
    void this.context?.close();
    this.context = null;
    this.analyserNode = null;
    this.gainNode = null;
  }
}
