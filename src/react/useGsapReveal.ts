"use client";

/**
 * useGsapReveal: scroll-triggered reveal animations via GSAP + ScrollTrigger.
 *
 * GSAP is the right tool for choreographed DOM/section reveals (it is not in the
 * R3F render loop). This hook batches children of a container and staggers them
 * in on scroll, and is a no-op under reduced motion (elements render visible).
 */

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMotionEnabled } from "./QualityProvider";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export function useGsapReveal<T extends HTMLElement>(selector = "[data-reveal]") {
  const containerRef = useRef<T>(null);
  const motion = useMotionEnabled();

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    if (!motion) return; // reduced motion: leave content in its natural state

    const ctx = gsap.context(() => {
      const targets = gsap.utils.toArray<HTMLElement>(selector);
      for (const el of targets) {
        gsap.from(el, {
          y: 40,
          autoAlpha: 0,
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: { trigger: el, start: "top 85%", once: true },
        });
      }
    }, root);

    return () => ctx.revert();
  }, [motion, selector]);

  return containerRef;
}
