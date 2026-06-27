"use client";

/**
 * useAudioReactive: lazily starts the AudioEngine on first user gesture, then
 * each R3F frame samples the spectrum and pushes mapped values into the provided
 * Uniforms via the tested AudioUniformBinder. The caller passes that uniforms
 * object straight to a material — no per-frame glue.
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AudioEngine, AudioUniformBinder, type AudioSource } from "@/engine/audio";
import type { Uniforms, UniformRecord } from "@/engine/shaders";

export function useAudioReactive<T extends UniformRecord>(
  url: string,
  uniforms: Uniforms<T>,
  map: Partial<Record<keyof T, AudioSource>>,
  options: { autoStartOnGesture?: boolean } = {},
): AudioEngine {
  const engine = useMemo(() => new AudioEngine(), []);
  const binder = useMemo(
    () => new AudioUniformBinder(uniforms, map as never),
    [uniforms, map],
  );
  const started = useRef(false);

  useEffect(() => {
    const start = (): void => {
      if (started.current) return;
      started.current = true;
      void engine.play(url, { loop: true, volume: 0.8 });
    };
    if (options.autoStartOnGesture ?? true) {
      window.addEventListener("pointerdown", start, { once: true });
      window.addEventListener("keydown", start, { once: true });
    }
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      engine.dispose();
    };
  }, [engine, url, options.autoStartOnGesture]);

  useFrame((_state, delta) => {
    const analysis = engine.update(delta);
    binder.apply(analysis);
  });

  return engine;
}
