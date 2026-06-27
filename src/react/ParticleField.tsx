"use client";

/**
 * ParticleField: mounts the CPU ParticleSystem + its zero-copy Three.js Points
 * adapter, sized by the device quality tier, and steps it on the R3F loop.
 *
 * The particle COUNT comes from the quality budget (Module 2), so low-end
 * devices automatically get a lighter field — no per-component tuning.
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { ParticleSystem, attractor, drag, flowField, type Initializer } from "@/engine/particles";
import { ThreePointsField } from "@/engine/particles/GpgpuParticles.three";
import { useQuality } from "./QualityProvider";

const sphereInit: Initializer = (rng, _i, out) => {
  // Emit on a fuzzy spherical shell for a nebula-like volume.
  const r = 3 + rng.gaussian() * 0.4;
  const theta = rng.range(0, Math.PI * 2);
  const phi = Math.acos(rng.range(-1, 1));
  out.x = r * Math.sin(phi) * Math.cos(theta);
  out.y = r * Math.cos(phi);
  out.z = r * Math.sin(phi) * Math.sin(theta);
  out.vx = 0;
  out.vy = 0;
  out.vz = 0;
  out.life = rng.range(4, 10);
};

export function ParticleField() {
  const quality = useQuality();

  const { system, field } = useMemo(() => {
    // Cap to a sensible CPU-path ceiling; beyond this you'd switch to GPGPU.
    const count = Math.min(quality.maxParticles, 120_000);
    const sys = new ParticleSystem({
      count,
      seed: "aether-hero",
      initializer: sphereInit,
      forces: [attractor(0, 0, 0, 1.2), drag(0.25), flowField(0.5, 0.35)],
    });
    return { system: sys, field: new ThreePointsField(sys, { size: 2.4, color: [0.42, 0.55, 1] }) };
  }, [quality.maxParticles]);

  useEffect(() => () => field.dispose(), [field]);

  useFrame((_state, delta) => {
    field.update(Math.min(delta, 1 / 30)); // clamp huge frames
  });

  return <primitive object={field.points} />;
}
