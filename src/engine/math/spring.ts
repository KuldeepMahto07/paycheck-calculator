/**
 * Spring: a stateful damped-harmonic-oscillator integrator.
 *
 * Used for organic, physics-flavored motion (magnetic cursors, camera targets,
 * UI overshoot) where exponential damping feels too "dead". Unlike a tween, a
 * spring has no fixed duration — it continuously chases a moving target and
 * carries velocity, so retargeting mid-flight stays smooth.
 *
 * Integration: semi-implicit (symplectic) Euler, sub-stepped to a fixed maximum
 * dt for numerical stability under frame spikes (a stiff spring integrated with
 * a large dt can otherwise diverge/explode).
 */

export interface SpringConfig {
  /** Restoring force per unit displacement. Higher = faster, tighter. */
  readonly stiffness: number;
  /** Velocity-opposing force. Higher = less oscillation. */
  readonly damping: number;
  /** Inertia. Higher = slower response. */
  readonly mass: number;
  /** Settle threshold for both displacement and velocity. */
  readonly precision: number;
  /** Max integration sub-step (seconds). Smaller = more stable & costly. */
  readonly maxSubStep: number;
}

export const DEFAULT_SPRING: SpringConfig = {
  stiffness: 170,
  damping: 26,
  mass: 1,
  precision: 1e-3,
  maxSubStep: 1 / 120,
};

export class Spring {
  private readonly config: SpringConfig;
  private position: number;
  private velocity = 0;
  private targetValue: number;

  constructor(initial = 0, config: Partial<SpringConfig> = {}) {
    this.config = { ...DEFAULT_SPRING, ...config };
    this.position = initial;
    this.targetValue = initial;
  }

  get value(): number {
    return this.position;
  }

  get target(): number {
    return this.targetValue;
  }

  set target(next: number) {
    this.targetValue = next;
  }

  /** True when the spring has effectively reached and stopped at its target. */
  get isSettled(): boolean {
    const { precision } = this.config;
    return (
      Math.abs(this.position - this.targetValue) < precision &&
      Math.abs(this.velocity) < precision
    );
  }

  /** Teleport to a value, clearing velocity (e.g. on reset / route change). */
  reset(value: number): void {
    this.position = value;
    this.targetValue = value;
    this.velocity = 0;
  }

  /** Advance the simulation by `dt` seconds and return the new value. */
  update(dt: number): number {
    if (dt <= 0) return this.position;

    const { stiffness, damping, mass, maxSubStep, precision } = this.config;
    let remaining = dt;

    while (remaining > 0) {
      const step = remaining > maxSubStep ? maxSubStep : remaining;
      const displacement = this.position - this.targetValue;
      const acceleration = (-stiffness * displacement - damping * this.velocity) / mass;
      // Semi-implicit Euler: update velocity first, then position with it.
      this.velocity += acceleration * step;
      this.position += this.velocity * step;
      remaining -= step;
    }

    // Snap to rest once within precision to avoid endless micro-jitter.
    if (
      Math.abs(this.position - this.targetValue) < precision &&
      Math.abs(this.velocity) < precision
    ) {
      this.position = this.targetValue;
      this.velocity = 0;
    }

    return this.position;
  }
}
