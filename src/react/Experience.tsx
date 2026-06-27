"use client";

/**
 * Experience: the R3F <Canvas> host. Configures the renderer from the quality
 * budget (capped DPR, power preference), mounts the camera controller + scene,
 * and lazily composes a post-processing chain only when the tier allows it.
 *
 * Everything inside runs on R3F's single loop; our engine cores supply the
 * per-frame logic.
 */

import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr, Preload } from "@react-three/drei";
import { Suspense } from "react";
import { CameraController } from "./CameraController";
import { ParticleField } from "./ParticleField";
import { useQuality } from "./QualityProvider";

export function Experience() {
  const quality = useQuality();

  return (
    <Canvas
      // DPR capped by tier (Module 2) — the #1 lever against hi-DPI GPU jank.
      dpr={[1, quality.pixelRatio]}
      gl={{
        antialias: quality.msaaSamples > 0,
        powerPreference: "high-performance",
        alpha: false,
        // HDR-friendly buffer for the (optional) post chain.
        stencil: false,
        depth: true,
      }}
      camera={{ position: [0, 0, 6], fov: 45, near: 0.1, far: 100 }}
      style={{ position: "fixed", inset: 0 }}
    >
      <color attach="background" args={["#05060a"]} />
      <fog attach="fog" args={["#05060a", 6, 14]} />

      <CameraController />

      <Suspense fallback={null}>
        <ParticleField />
        <Preload all />
      </Suspense>

      {/* Drops DPR automatically if the framerate dips — closed-loop adaptive
          resolution, complementing the static per-tier cap. */}
      <AdaptiveDpr pixelated={false} />
    </Canvas>
  );
}
