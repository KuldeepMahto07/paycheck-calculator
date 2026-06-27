/**
 * AssetManager: prioritized, concurrency-limited asset loading with a weighted
 * progress signal and leak-proof disposal.
 *
 * Design rationale:
 *  - A creative site must show a meaningful loader and hold the intro until the
 *    *critical* assets are ready while deferring the rest. So requests carry a
 *    `priority` (higher loads first) and a `weight` (so a 50MB model dominates
 *    the progress bar more than a 2KB icon).
 *  - Concurrency is capped: firing 100 fetches at once starves the network and
 *    stalls the high-priority ones. We run N at a time, always picking the
 *    highest-priority pending request next.
 *  - Loader-agnostic via an injected `Loader<T>` per type, so the queue/progress
 *    logic is fully unit-testable with fakes; Three.js loaders are adapters.
 *  - Tracks every loaded asset and disposes Disposables on teardown — no GPU
 *    leaks across route changes.
 */

import { EventBus } from "../core/EventBus.js";
import type { Disposable } from "../core/types.js";
import { saturate } from "../math/scalar.js";

export interface Loader<T = unknown> {
  load(url: string, onProgress?: (ratio: number) => void, signal?: AbortSignal): Promise<T>;
}

export interface AssetRequest {
  /** Unique cache key. Re-adding a known key is ignored (dedupe). */
  readonly key: string;
  readonly url: string;
  /** Loader registry key (e.g. "texture", "gltf"). */
  readonly type: string;
  /** Higher loads first. Default 0. */
  readonly priority?: number;
  /** Relative contribution to the progress bar. Default 1. */
  readonly weight?: number;
}

export interface AssetProgress {
  /** Count of completed assets. */
  readonly loaded: number;
  /** Count of tracked assets. */
  readonly total: number;
  /** Weighted completion ratio in [0,1]. */
  readonly ratio: number;
}

export interface AssetManagerEvents extends Record<string, unknown> {
  progress: AssetProgress;
  loaded: { key: string };
  error: { key: string; error: unknown };
  complete: void;
}

export interface AssetManagerOptions {
  readonly loaders: Record<string, Loader>;
  /** Max simultaneous loads. Default 6 (typical browser per-host limit). */
  readonly concurrency?: number;
}

interface Tracked extends AssetRequest {
  readonly weight: number;
  readonly priority: number;
}

function isDisposable(value: unknown): value is Disposable {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { dispose?: unknown }).dispose === "function"
  );
}

export class AssetManager implements Disposable {
  readonly events = new EventBus<AssetManagerEvents>();

  private readonly loaders: Record<string, Loader>;
  private readonly concurrency: number;

  private readonly queue: Tracked[] = [];
  private readonly assets = new Map<string, unknown>();
  private readonly ratios = new Map<string, number>();
  private readonly weights = new Map<string, number>();
  private readonly known = new Set<string>();
  private readonly controllers = new Map<string, AbortController>();

  private active = 0;
  private running = false;
  private disposed = false;
  private completeResolvers: Array<() => void> = [];

  constructor(options: AssetManagerOptions) {
    this.loaders = options.loaders;
    this.concurrency = Math.max(1, options.concurrency ?? 6);
  }

  /** Queue one or more requests (deduped by key). */
  add(requests: AssetRequest | readonly AssetRequest[]): this {
    const list = Array.isArray(requests) ? requests : [requests as AssetRequest];
    for (const req of list) {
      if (this.known.has(req.key)) continue; // dedupe
      const tracked: Tracked = {
        ...req,
        weight: req.weight ?? 1,
        priority: req.priority ?? 0,
      };
      this.known.add(req.key);
      this.weights.set(req.key, tracked.weight);
      this.ratios.set(req.key, 0);
      this.queue.push(tracked);
    }
    // Highest priority first; Array.sort is stable so equal priorities keep
    // insertion order (FIFO within a priority band).
    this.queue.sort((a, b) => b.priority - a.priority);
    if (this.running) this.pump();
    return this;
  }

  /** Begin processing. Resolves when the queue drains (also fires "complete"). */
  start(): Promise<void> {
    if (this.disposed) return Promise.reject(new Error("AssetManager disposed"));
    this.running = true;
    return new Promise<void>((resolve) => {
      this.completeResolvers.push(resolve);
      this.pump();
    });
  }

  get<T>(key: string): T | undefined {
    return this.assets.get(key) as T | undefined;
  }

  has(key: string): boolean {
    return this.assets.has(key);
  }

  get progress(): AssetProgress {
    return this.computeProgress();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    for (const controller of this.controllers.values()) controller.abort();
    this.controllers.clear();
    for (const asset of this.assets.values()) {
      if (isDisposable(asset)) asset.dispose();
    }
    this.assets.clear();
    this.ratios.clear();
    this.weights.clear();
    this.known.clear();
    this.queue.length = 0;
    this.events.clear();
    this.completeResolvers = [];
  }

  // --- internals ---

  private pump(): void {
    if (this.disposed) return;
    while (this.active < this.concurrency && this.queue.length > 0) {
      const req = this.queue.shift() as Tracked;
      this.active += 1;
      void this.run(req);
    }
    if (this.active === 0 && this.queue.length === 0 && this.running) {
      this.finish();
    }
  }

  private async run(req: Tracked): Promise<void> {
    const loader = this.loaders[req.type];
    try {
      if (!loader) throw new Error(`No loader registered for type "${req.type}"`);
      const controller = new AbortController();
      this.controllers.set(req.key, controller);

      const asset = await loader.load(
        req.url,
        (ratio) => {
          this.ratios.set(req.key, saturate(ratio));
          this.emitProgress();
        },
        controller.signal,
      );

      this.assets.set(req.key, asset);
      this.ratios.set(req.key, 1);
      this.events.emit("loaded", { key: req.key });
    } catch (error) {
      // Mark as "resolved" for progress so one failure can't stall the bar/complete.
      this.ratios.set(req.key, 1);
      this.events.emit("error", { key: req.key, error });
    } finally {
      this.controllers.delete(req.key);
      this.active -= 1;
      this.emitProgress();
      this.pump();
    }
  }

  private computeProgress(): AssetProgress {
    let totalWeight = 0;
    let loadedWeight = 0;
    let loadedCount = 0;
    for (const [key, weight] of this.weights) {
      totalWeight += weight;
      const ratio = this.ratios.get(key) ?? 0;
      loadedWeight += ratio * weight;
      if (ratio >= 1) loadedCount += 1;
    }
    return {
      loaded: loadedCount,
      total: this.weights.size,
      ratio: totalWeight === 0 ? 1 : loadedWeight / totalWeight,
    };
  }

  private emitProgress(): void {
    this.events.emit("progress", this.computeProgress());
  }

  private finish(): void {
    if (!this.running) return;
    this.running = false;
    this.events.emit("complete", undefined);
    const resolvers = this.completeResolvers;
    this.completeResolvers = [];
    for (const resolve of resolvers) resolve();
  }
}
