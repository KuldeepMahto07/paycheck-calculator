/**
 * RenderTargetPool: recycles render targets (FBOs) across frames.
 *
 * Why pool at all:
 *  - Allocating/freeing GPU textures every frame is expensive and fragments GPU
 *    memory; post-processing wants several scratch buffers per frame.
 *  - Targets are bucketed by an exact descriptor key (size + format + samples +
 *    depth). `acquire` reuses a matching idle target or creates one; `release`
 *    returns it to the idle pool for reuse next frame.
 *  - On viewport resize, old-size targets simply stop matching the key and are
 *    reclaimed by `prune()` — no manual bookkeeping, no leaks.
 *
 * This whole class is renderer-agnostic (it only calls the injected factory and
 * `target.dispose()`), so its reuse/leak behavior is unit-tested with a fake.
 */

import type { Disposable } from "../core/types.js";
import type { RenderTarget, RenderTargetDescriptor, RenderTargetFactory } from "./types.js";

export interface PoolStats {
  /** Targets created via the factory over the pool's lifetime. */
  readonly created: number;
  /** Times acquire() satisfied a request from the idle pool. */
  readonly reused: number;
  /** Currently checked-out targets. */
  readonly inUse: number;
  /** Currently idle (available for reuse) targets. */
  readonly idle: number;
}

function keyOf(d: RenderTargetDescriptor): string {
  return `${d.width}x${d.height}|${d.format ?? "rgba8"}|s${d.samples ?? 0}|d${d.depth ? 1 : 0}`;
}

export class RenderTargetPool implements Disposable {
  private readonly factory: RenderTargetFactory;
  private readonly idleByKey = new Map<string, RenderTarget[]>();
  private readonly keyOfTarget = new Map<RenderTarget, string>();
  private readonly inUseSet = new Set<RenderTarget>();

  private createdCount = 0;
  private reusedCount = 0;
  private disposed = false;

  constructor(factory: RenderTargetFactory) {
    this.factory = factory;
  }

  /** Get a target matching `descriptor`, reusing an idle one when possible. */
  acquire(descriptor: RenderTargetDescriptor): RenderTarget {
    if (this.disposed) throw new Error("RenderTargetPool: acquire after dispose()");
    const key = keyOf(descriptor);
    const idle = this.idleByKey.get(key);

    let target: RenderTarget;
    if (idle && idle.length > 0) {
      target = idle.pop() as RenderTarget;
      this.reusedCount += 1;
    } else {
      target = this.factory.create(descriptor);
      this.keyOfTarget.set(target, key);
      this.createdCount += 1;
    }

    this.inUseSet.add(target);
    return target;
  }

  /** Return a target to the idle pool for reuse. Safe to call once per target. */
  release(target: RenderTarget): void {
    if (!this.inUseSet.delete(target)) return; // not ours / already released
    const key = this.keyOfTarget.get(target);
    if (key === undefined) {
      target.dispose();
      return;
    }
    let idle = this.idleByKey.get(key);
    if (!idle) {
      idle = [];
      this.idleByKey.set(key, idle);
    }
    idle.push(target);
  }

  /** Dispose all idle targets (e.g. after a resize made their size obsolete). */
  prune(): void {
    for (const list of this.idleByKey.values()) {
      for (const target of list) {
        this.keyOfTarget.delete(target);
        target.dispose();
      }
    }
    this.idleByKey.clear();
  }

  get stats(): PoolStats {
    let idle = 0;
    for (const list of this.idleByKey.values()) idle += list.length;
    return {
      created: this.createdCount,
      reused: this.reusedCount,
      inUse: this.inUseSet.size,
      idle,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.prune();
    for (const target of this.inUseSet) target.dispose();
    this.inUseSet.clear();
    this.keyOfTarget.clear();
  }
}
