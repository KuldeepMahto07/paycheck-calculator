/**
 * SceneManager: registry + single-active-scene lifecycle controller.
 *
 * Guarantees a clean handoff: each scene is `init()`-ed at most once (lazily, on
 * first activation), the outgoing scene is `stop()`-ed before the incoming one
 * is `start()`-ed, and `dispose()` tears everything down exactly once. This is
 * the backbone the Transition Engine (Module 11) will drive during route
 * changes — keeping GPU resources from leaking across navigations.
 */

import { EventBus } from "../core/EventBus.js";
import type { Disposable } from "../core/types.js";
import type { Scene, SceneManagerEvents } from "./types.js";

export class SceneManager implements Disposable {
  readonly events = new EventBus<SceneManagerEvents>();

  private readonly scenes = new Map<string, Scene>();
  private readonly initialized = new Set<string>();
  private activeName: string | null = null;
  private disposed = false;

  /** Register a scene. Throws on duplicate names to catch wiring mistakes. */
  register(scene: Scene): this {
    if (this.scenes.has(scene.name)) {
      throw new Error(`SceneManager: a scene named "${scene.name}" is already registered`);
    }
    this.scenes.set(scene.name, scene);
    return this;
  }

  has(name: string): boolean {
    return this.scenes.has(name);
  }

  get active(): Scene | null {
    return this.activeName ? (this.scenes.get(this.activeName) ?? null) : null;
  }

  get activeSceneName(): string | null {
    return this.activeName;
  }

  /**
   * Activate a scene by name. Deactivates the current one first. Returns a
   * promise because a scene's `init()` may be async (asset warm-up).
   */
  async activate(name: string): Promise<void> {
    if (this.disposed) throw new Error("SceneManager: cannot activate after dispose()");
    const next = this.scenes.get(name);
    if (!next) throw new Error(`SceneManager: unknown scene "${name}"`);
    if (this.activeName === name) return;

    // Deactivate the outgoing scene.
    const current = this.active;
    if (current) {
      current.stop?.();
      this.events.emit("deactivated", { name: current.name });
    }

    // Lazily initialize the incoming scene exactly once.
    if (!this.initialized.has(name)) {
      await next.init?.();
      this.initialized.add(name);
    }

    next.start?.();
    this.activeName = name;
    this.events.emit("activated", { name });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active?.stop?.();
    for (const scene of this.scenes.values()) scene.dispose();
    this.scenes.clear();
    this.initialized.clear();
    this.activeName = null;
    this.events.clear();
  }
}
