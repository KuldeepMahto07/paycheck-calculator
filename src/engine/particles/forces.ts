/**
 * Composable force fields. Each is pure and deterministic so the whole
 * simulation is reproducible from a seed. They write into the shared
 * ForceAccumulator to avoid per-particle allocation.
 */

import type { ForceAccumulator, ForceField, ParticleView } from "./types.js";

/** Constant acceleration (gravity, wind). */
export function constantForce(x: number, y: number, z: number): ForceField {
  return {
    apply(_p, out) {
      out.add(x, y, z);
    },
  };
}

/** Linear drag: opposes velocity, bleeding off energy. `k` is the coefficient. */
export function drag(k: number): ForceField {
  return {
    apply(p, out) {
      out.add(-k * p.vx, -k * p.vy, -k * p.vz);
    },
  };
}

/**
 * Softened inverse-square attraction toward a point. Softening avoids the
 * singularity (and NaN) as a particle approaches the center.
 */
export function attractor(
  cx: number,
  cy: number,
  cz: number,
  strength: number,
  softening = 0.1,
): ForceField {
  const soft2 = softening * softening;
  return {
    apply(p, out) {
      const dx = cx - p.x;
      const dy = cy - p.y;
      const dz = cz - p.z;
      const inv = strength / (dx * dx + dy * dy + dz * dz + soft2);
      out.add(dx * inv, dy * inv, dz * inv);
    },
  };
}

/** Tangential swirl around the +Y axis, producing orbital motion in XZ. */
export function swirlY(strength: number): ForceField {
  return {
    apply(p, out) {
      out.add(-p.z * strength, 0, p.x * strength);
    },
  };
}

/**
 * Cheap curl-like flow field from trig of position — gives organic, swirling
 * motion without a noise texture. Deterministic (pure function of position).
 */
export function flowField(strength: number, frequency: number): ForceField {
  return {
    apply(p: ParticleView, out: ForceAccumulator, time: number) {
      const f = frequency;
      const t = time * 0.1;
      const fx = Math.sin(p.y * f + t) - Math.cos(p.z * f + t);
      const fy = Math.sin(p.z * f + t) - Math.cos(p.x * f + t);
      const fz = Math.sin(p.x * f + t) - Math.cos(p.y * f + t);
      out.add(fx * strength, fy * strength, fz * strength);
    },
  };
}
