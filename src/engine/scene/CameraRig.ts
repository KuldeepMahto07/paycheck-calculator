/**
 * CameraRig: computes a camera transform each frame from high-level intent
 * (a base framing + pointer parallax + idle "breathing"), fully decoupled from
 * any renderer. A Three.js controller just copies `position`/`target`/`fov`
 * onto a PerspectiveCamera every frame.
 *
 * Why a pure rig:
 *  - The "feel" (damping, parallax depth, FOV drift) is the hard, tunable part.
 *    Keeping it renderer-free means we can unit-test the motion deterministically
 *    and reuse it under WebGL or WebGPU unchanged.
 *  - Respects reduced-motion: when motion is disabled, parallax and breathing
 *    collapse to zero so the camera holds a still, accessible framing.
 */

import { Vec3 } from "../math/vec3.js";

export interface CameraRigOptions {
  readonly position?: readonly [number, number, number];
  readonly target?: readonly [number, number, number];
  readonly fov?: number;
  /** World-space camera offset at full pointer deflection. Default 0.6. */
  readonly parallaxStrength?: number;
  /** Fraction of parallax also applied to the look-at target. Default 0.3. */
  readonly targetParallaxRatio?: number;
  /** Damping rate for position/target follow. Default 3. */
  readonly damping?: number;
  /** Peak FOV drift (degrees) for idle breathing. Default 1.2. */
  readonly fovBreathAmplitude?: number;
  /** Breathing angular speed (rad/s). Default 0.4. */
  readonly fovBreathSpeed?: number;
  /** When false, parallax & breathing are disabled (reduced motion). Default true. */
  readonly enableMotion?: boolean;
}

const DEFAULTS = {
  parallaxStrength: 0.6,
  targetParallaxRatio: 0.3,
  damping: 3,
  fovBreathAmplitude: 1.2,
  fovBreathSpeed: 0.4,
  enableMotion: true,
} as const;

export class CameraRig {
  /** Smoothed camera position (read by the renderer adapter). */
  readonly position = new Vec3();
  /** Smoothed look-at target. */
  readonly target = new Vec3();
  /** Current vertical field of view in degrees. */
  fov: number;

  private readonly basePosition = new Vec3();
  private readonly baseTarget = new Vec3();
  private baseFov: number;

  // Scratch vectors reused every frame to avoid per-frame allocation.
  private readonly desiredPosition = new Vec3();
  private readonly desiredTarget = new Vec3();

  private parallaxStrength: number;
  private readonly targetParallaxRatio: number;
  private readonly damping: number;
  private readonly fovBreathAmplitude: number;
  private readonly fovBreathSpeed: number;
  private enableMotion: boolean;

  constructor(options: CameraRigOptions = {}) {
    const pos = options.position ?? [0, 0, 5];
    const tgt = options.target ?? [0, 0, 0];
    this.baseFov = options.fov ?? 50;
    this.fov = this.baseFov;

    this.basePosition.set(pos[0], pos[1], pos[2]);
    this.baseTarget.set(tgt[0], tgt[1], tgt[2]);
    // Start settled at the base framing.
    this.position.copy(this.basePosition);
    this.target.copy(this.baseTarget);

    this.parallaxStrength = options.parallaxStrength ?? DEFAULTS.parallaxStrength;
    this.targetParallaxRatio = options.targetParallaxRatio ?? DEFAULTS.targetParallaxRatio;
    this.damping = options.damping ?? DEFAULTS.damping;
    this.fovBreathAmplitude = options.fovBreathAmplitude ?? DEFAULTS.fovBreathAmplitude;
    this.fovBreathSpeed = options.fovBreathSpeed ?? DEFAULTS.fovBreathSpeed;
    this.enableMotion = options.enableMotion ?? DEFAULTS.enableMotion;
  }

  /** Re-frame the shot. The rig damps from its current pose to the new base. */
  setBase(
    position: readonly [number, number, number],
    target: readonly [number, number, number],
    fov?: number,
  ): void {
    this.basePosition.set(position[0], position[1], position[2]);
    this.baseTarget.set(target[0], target[1], target[2]);
    if (fov !== undefined) this.baseFov = fov;
  }

  /** Enable/disable motion at runtime (e.g. reacting to prefers-reduced-motion). */
  setMotionEnabled(enabled: boolean): void {
    this.enableMotion = enabled;
  }

  /** Move the base position along the view axis (toward/away from target). */
  dolly(distance: number): void {
    this.desiredPosition.copy(this.basePosition).sub(this.baseTarget);
    const len = this.desiredPosition.length();
    if (len === 0) return;
    const next = Math.max(0.001, len + distance);
    this.desiredPosition.scale(next / len);
    this.basePosition.copy(this.baseTarget).add(this.desiredPosition);
  }

  /**
   * Advance the rig.
   * @param dt seconds since last frame
   * @param pointerX normalized pointer X in [-1,1]
   * @param pointerY normalized pointer Y in [-1,1]
   * @param elapsed total seconds (drives breathing phase)
   */
  update(dt: number, pointerX: number, pointerY: number, elapsed: number): void {
    const px = this.enableMotion ? pointerX * this.parallaxStrength : 0;
    const py = this.enableMotion ? pointerY * this.parallaxStrength : 0;

    this.desiredPosition.copy(this.basePosition);
    this.desiredPosition.x += px;
    this.desiredPosition.y += py;

    this.desiredTarget.copy(this.baseTarget);
    this.desiredTarget.x += px * this.targetParallaxRatio;
    this.desiredTarget.y += py * this.targetParallaxRatio;

    this.position.damp(this.desiredPosition, this.damping, dt);
    this.target.damp(this.desiredTarget, this.damping, dt);

    const breath = this.enableMotion
      ? Math.sin(elapsed * this.fovBreathSpeed) * this.fovBreathAmplitude
      : 0;
    this.fov = this.baseFov + breath;
  }
}
