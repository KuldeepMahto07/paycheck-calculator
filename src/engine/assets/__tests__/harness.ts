/**
 * Test loaders for AssetManager. `ControlledLoader` lets a test decide exactly
 * when each load resolves/rejects (to probe concurrency, priority, progress);
 * `AutoLoader` resolves on the next microtask (for end-to-end flows).
 */

import type { Loader } from "../AssetManager.js";

export class Deferred<T> {
  resolve!: (value: T) => void;
  reject!: (reason?: unknown) => void;
  readonly promise: Promise<T>;
  constructor() {
    this.promise = new Promise<T>((res, rej) => {
      this.resolve = res;
      this.reject = rej;
    });
  }
}

export class ControlledLoader implements Loader {
  readonly starts: string[] = [];
  active = 0;
  maxActive = 0;
  private readonly deferreds = new Map<string, Deferred<unknown>>();
  private readonly progressCbs = new Map<string, (ratio: number) => void>();

  load(url: string, onProgress?: (ratio: number) => void, signal?: AbortSignal): Promise<unknown> {
    this.starts.push(url);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    if (onProgress) this.progressCbs.set(url, onProgress);
    if (signal) signal.addEventListener("abort", () => this.deferreds.get(url)?.reject(new Error("aborted")));

    const d = new Deferred<unknown>();
    this.deferreds.set(url, d);
    return d.promise.finally(() => {
      this.active -= 1;
    });
  }

  emitProgress(url: string, ratio: number): void {
    this.progressCbs.get(url)?.(ratio);
  }

  settle(url: string, asset: unknown = {}): void {
    this.deferreds.get(url)?.resolve(asset);
  }

  fail(url: string, error: unknown = new Error("load failed")): void {
    this.deferreds.get(url)?.reject(error);
  }
}

export class AutoLoader implements Loader {
  constructor(private readonly make: (url: string) => unknown = () => ({})) {}
  load(url: string): Promise<unknown> {
    return Promise.resolve(this.make(url));
  }
}

/** Flush pending microtasks/timers so async settlement is observable in tests. */
export function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
