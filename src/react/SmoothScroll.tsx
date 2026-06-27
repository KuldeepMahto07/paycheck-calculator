"use client";

/**
 * SmoothScroll: Lenis-based momentum scrolling, feeding the engine's pure
 * ScrollSignal so the rest of the app reads a smoothed progress/velocity from a
 * tested core rather than raw scroll events. Disabled under reduced motion.
 *
 * Browser-only (uses `lenis` + window). Exposes scroll state via context.
 */

import Lenis from "lenis";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollSignal } from "@/engine/input";
import { useMotionEnabled } from "./QualityProvider";

interface ScrollState {
  progress: number;
  velocity: number;
}

const ScrollContext = createContext<ScrollState>({ progress: 0, velocity: 0 });

export function useScroll(): ScrollState {
  return useContext(ScrollContext);
}

export function SmoothScroll({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ScrollState>({ progress: 0, velocity: 0 });
  const signalRef = useRef(new ScrollSignal({ smoothing: 10 }));
  const motion = useMotionEnabled();

  useEffect(() => {
    if (!motion) return; // honor reduced-motion: native scrolling, no smoothing
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    const signal = signalRef.current;

    let raf = 0;
    let last = performance.now();
    const loop = (now: number): void => {
      lenis.raf(now);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      signal.setRaw(window.scrollY, max);
      signal.update(dt);
      setState({ progress: signal.progress, velocity: signal.velocity });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, [motion]);

  return <ScrollContext.Provider value={state}>{children}</ScrollContext.Provider>;
}
