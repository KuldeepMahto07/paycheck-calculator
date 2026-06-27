/**
 * PointerSignal: turns noisy, event-driven pointer input into smooth, sampled
 * signals the render loop can consume every frame.
 *
 * Why this exists:
 *  - Pointer events arrive at irregular times; feeding raw coordinates into
 *    shaders/cameras produces jitter. We expose a frame-rate-independent damped
 *    position plus a derived velocity.
 *  - Coordinates are normalized to [-1, 1] with +Y up (GL convention), so the
 *    signal is resolution-independent and drop-in for uniforms.
 *  - Framework-agnostic: it never touches the DOM. A thin browser binding calls
 *    `setFromClient`/`setDown`; this class just integrates over `dt`.
 */

import { damp } from "../math/damp.js";
import { clamp } from "../math/scalar.js";

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface PointerSignalOptions {
  /** Damping rate; higher = snappier follow. Default 12. */
  readonly smoothing?: number;
  /** Seconds without movement before `isIdle` becomes true. Default 2. */
  readonly idleDelay?: number;
}

const DEFAULT_SMOOTHING = 12;
const DEFAULT_IDLE_DELAY = 2;

export class PointerSignal {
  private readonly lambda: number;
  private readonly idleDelay: number;

  private rawX = 0;
  private rawY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private prevX = 0;
  private prevY = 0;
  private velX = 0;
  private velY = 0;
  private down = false;
  private hasInteracted = false;
  private timeSinceMove = Number.POSITIVE_INFINITY;

  constructor(options: PointerSignalOptions = {}) {
    this.lambda = options.smoothing ?? DEFAULT_SMOOTHING;
    this.idleDelay = options.idleDelay ?? DEFAULT_IDLE_DELAY;
  }

  /** Feed a client-space pointer position (e.g. from a pointermove event). */
  setFromClient(clientX: number, clientY: number, viewportWidth: number, viewportHeight: number): void {
    if (viewportWidth <= 0 || viewportHeight <= 0) return;
    const nx = (clientX / viewportWidth) * 2 - 1;
    const ny = -((clientY / viewportHeight) * 2 - 1); // flip Y so up is +1
    this.setRaw(nx, ny);
  }

  /** Feed an already-normalized [-1,1] target directly. */
  setRaw(x: number, y: number): void {
    const cx = clamp(x, -1, 1);
    const cy = clamp(y, -1, 1);
    if (cx !== this.rawX || cy !== this.rawY) {
      this.timeSinceMove = 0;
      this.hasInteracted = true;
    }
    this.rawX = cx;
    this.rawY = cy;
  }

  setDown(isDown: boolean): void {
    this.down = isDown;
  }

  /** Advance smoothing by `dt` seconds. Call once per frame from the Ticker. */
  update(dt: number): void {
    this.smoothX = damp(this.smoothX, this.rawX, this.lambda, dt);
    this.smoothY = damp(this.smoothY, this.rawY, this.lambda, dt);

    if (dt > 0) {
      this.velX = (this.smoothX - this.prevX) / dt;
      this.velY = (this.smoothY - this.prevY) / dt;
    }
    this.prevX = this.smoothX;
    this.prevY = this.smoothY;

    if (this.timeSinceMove !== Number.POSITIVE_INFINITY) {
      this.timeSinceMove += dt;
    }
  }

  /** Raw (unsmoothed) target in [-1,1]. */
  get raw(): Vec2 {
    return { x: this.rawX, y: this.rawY };
  }

  /** Smoothed position in [-1,1]. */
  get position(): Vec2 {
    return { x: this.smoothX, y: this.smoothY };
  }

  /** Smoothed velocity in units/second. */
  get velocity(): Vec2 {
    return { x: this.velX, y: this.velY };
  }

  /** Scalar speed (magnitude of velocity). */
  get speed(): number {
    return Math.hypot(this.velX, this.velY);
  }

  get isDown(): boolean {
    return this.down;
  }

  /** True once the user has moved at least once. */
  get isActive(): boolean {
    return this.hasInteracted;
  }

  /** True after `idleDelay` seconds without movement. */
  get isIdle(): boolean {
    return this.timeSinceMove >= this.idleDelay;
  }
}
