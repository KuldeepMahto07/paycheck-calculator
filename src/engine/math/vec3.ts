/**
 * Vec3: a small, MUTABLE 3D vector.
 *
 * Deliberately mutable with in-place ops (`add`, `damp`, ...) so per-frame
 * camera/particle math allocates nothing — a key requirement for steady frame
 * times (GC pauses are a top cause of jank). Use `clone()` when you need a copy.
 * Kept independent of Three.js so the core stays portable and testable.
 */

import { damp as dampScalar } from "./damp.js";

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export class Vec3 implements Vec3Like {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}

  set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copy(v: Vec3Like): this {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }

  add(v: Vec3Like): this {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }

  /** Add `v * scalar` in place (fused multiply-add; avoids a temp vector). */
  addScaled(v: Vec3Like, scalar: number): this {
    this.x += v.x * scalar;
    this.y += v.y * scalar;
    this.z += v.z * scalar;
    return this;
  }

  sub(v: Vec3Like): this {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    return this;
  }

  scale(s: number): this {
    this.x *= s;
    this.y *= s;
    this.z *= s;
    return this;
  }

  lengthSq(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  length(): number {
    return Math.sqrt(this.lengthSq());
  }

  distanceTo(v: Vec3Like): number {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    const dz = this.z - v.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  normalize(): this {
    const len = this.length();
    return len === 0 ? this : this.scale(1 / len);
  }

  /** Linear interpolate toward `v` by `t` in place. */
  lerp(v: Vec3Like, t: number): this {
    this.x += (v.x - this.x) * t;
    this.y += (v.y - this.y) * t;
    this.z += (v.z - this.z) * t;
    return this;
  }

  /** Frame-rate-independent damp toward `target` in place. */
  damp(target: Vec3Like, lambda: number, dt: number): this {
    this.x = dampScalar(this.x, target.x, lambda, dt);
    this.y = dampScalar(this.y, target.y, lambda, dt);
    this.z = dampScalar(this.z, target.z, lambda, dt);
    return this;
  }

  clone(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  equals(v: Vec3Like, epsilon = 1e-6): boolean {
    return (
      Math.abs(this.x - v.x) <= epsilon &&
      Math.abs(this.y - v.y) <= epsilon &&
      Math.abs(this.z - v.z) <= epsilon
    );
  }

  toArray(): [number, number, number] {
    return [this.x, this.y, this.z];
  }
}
