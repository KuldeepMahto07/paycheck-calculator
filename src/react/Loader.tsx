"use client";

/**
 * Loader: an accessible loading overlay driven by an AssetManager's weighted
 * progress signal. Fades out on completion. The progress bar exposes ARIA
 * attributes so assistive tech announces load state.
 */

import { useEffect, useState } from "react";
import type { AssetManager } from "@/engine/assets";

export function useAssetProgress(manager: AssetManager): { ratio: number; done: boolean } {
  const [ratio, setRatio] = useState(manager.progress.ratio);
  const [done, setDone] = useState(manager.progress.ratio >= 1);

  useEffect(() => {
    const offProgress = manager.events.on("progress", (p) => setRatio(p.ratio));
    const offComplete = manager.events.on("complete", () => setDone(true));
    return () => {
      offProgress();
      offComplete();
    };
  }, [manager]);

  return { ratio, done };
}

export function Loader({ manager }: { manager: AssetManager }) {
  const { ratio, done } = useAssetProgress(manager);
  const pct = Math.round(ratio * 100);

  return (
    <div
      aria-hidden={done}
      style={{
        position: "fixed",
        inset: 0,
        display: "grid",
        placeItems: "center",
        background: "var(--bg)",
        opacity: done ? 0 : 1,
        transition: "opacity 600ms ease",
        pointerEvents: done ? "none" : "auto",
        zIndex: 1000,
      }}
    >
      <div style={{ width: "min(320px, 70vw)" }}>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Loading experience"
          style={{ height: 2, background: "#1b1f2a", overflow: "hidden" }}
        >
          <div
            style={{
              height: "100%",
              width: `${pct}%`,
              background: "var(--accent)",
              transition: "width 200ms ease",
            }}
          />
        </div>
        <p style={{ marginTop: 12, color: "var(--muted)", fontSize: 12, letterSpacing: "0.1em" }}>
          {pct}%
        </p>
      </div>
    </div>
  );
}
