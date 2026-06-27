"use client";

/**
 * Cursor: an inertial custom cursor driven by the engine's PointerSignal.
 *
 * Lives in the DOM (not the canvas) so it composites above everything and stays
 * crisp. It runs its own lightweight rAF loop because it must keep moving even
 * when the WebGL canvas is paused/offscreen. Disabled for reduced-motion and
 * coarse (touch) pointers.
 */

import { useEffect, useRef } from "react";
import { PointerSignal } from "@/engine/input";
import { useMotionEnabled } from "./QualityProvider";

export function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotionEnabled();

  useEffect(() => {
    const el = ref.current;
    if (!el || !motion) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    document.body.dataset.customCursor = "true";
    const pointer = new PointerSignal({ smoothing: 18 });

    const onMove = (e: PointerEvent): void => {
      pointer.setFromClient(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
    };
    const onDown = (): void => pointer.setDown(true);
    const onUp = (): void => pointer.setDown(false);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      pointer.update(dt);
      // Map normalized [-1,1] back to screen px for the transform.
      const x = ((pointer.position.x + 1) / 2) * window.innerWidth;
      const y = ((1 - pointer.position.y) / 2) * window.innerHeight;
      const scale = pointer.isDown ? 0.6 : 1 + Math.min(0.6, pointer.speed * 0.15);
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      delete document.body.dataset.customCursor;
    };
  }, [motion]);

  if (!motion) return null;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: 24,
        height: 24,
        borderRadius: "50%",
        border: "1.5px solid var(--accent)",
        pointerEvents: "none",
        zIndex: 9999,
        mixBlendMode: "difference",
        willChange: "transform",
      }}
    />
  );
}
