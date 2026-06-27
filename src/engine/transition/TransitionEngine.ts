/**
 * TransitionEngine: choreographs scene-to-scene cross-fades.
 *
 * It produces a normalized, eased `progress` (0→1) that a renderer binds to a
 * crossfade uniform (mixing the outgoing scene's render target with the
 * incoming one), and it performs the actual `SceneManager.activate()` swap at a
 * configurable midpoint so the incoming scene is live exactly when it starts
 * dominating the blend.
 *
 * Robustness this provides:
 *  - Retargeting mid-flight: asking to go to C while transitioning to B queues
 *    C and runs it once B finishes — never overlapping swaps (which would leak
 *    or double-activate scenes).
 *  - Reduced motion: with motion disabled, transitions are instantaneous.
 *  - Promise per request: `to()` resolves when that destination is reached.
 *
 * Renderer-agnostic and driven by the single Ticker (`update(dt)`), so the whole
 * state machine is deterministically unit-tested without a GPU.
 */

import { EventBus } from "../core/EventBus.js";
import type { Disposable } from "../core/types.js";
import { Tween } from "../animation/Tween.js";
import type { EasingName } from "../math/easing.js";
import type { SceneManager } from "../scene/SceneManager.js";

export type TransitionPhase = "out" | "in";

export interface TransitionEvents extends Record<string, unknown> {
  start: { from: string | null; to: string };
  progress: { progress: number; phase: TransitionPhase };
  swap: { from: string | null; to: string };
  complete: { to: string };
}

export interface TransitionEngineOptions {
  /** Transition duration in seconds. Default 1. */
  readonly duration?: number;
  readonly easing?: EasingName;
  /** Normalized time at which the scene swap happens. Default 0.5. */
  readonly swapAt?: number;
  /** When false, transitions are instantaneous (reduced motion). Default true. */
  readonly enableMotion?: boolean;
}

export class TransitionEngine implements Disposable {
  readonly events = new EventBus<TransitionEvents>();

  private readonly sceneManager: SceneManager;
  private readonly duration: number;
  private readonly easing: EasingName;
  private readonly swapAt: number;
  private enableMotion: boolean;

  private tween: Tween | null = null;
  private targetName: string | null = null;
  private fromName: string | null = null;
  private swapped = false;
  private transitioning = false;
  private disposed = false;

  private activeResolvers: Array<() => void> = [];
  private pendingName: string | null = null;
  private pendingResolvers: Array<() => void> = [];

  private easedProgress = 0;

  constructor(sceneManager: SceneManager, options: TransitionEngineOptions = {}) {
    this.sceneManager = sceneManager;
    this.duration = Math.max(0, options.duration ?? 1);
    this.easing = options.easing ?? "easeInOutCubic";
    this.swapAt = Math.min(1, Math.max(0, options.swapAt ?? 0.5));
    this.enableMotion = options.enableMotion ?? true;
  }

  get isTransitioning(): boolean {
    return this.transitioning;
  }

  /** Eased blend value in [0,1]. */
  get progress(): number {
    return this.easedProgress;
  }

  get phase(): TransitionPhase {
    return this.swapped ? "in" : "out";
  }

  setMotionEnabled(enabled: boolean): void {
    this.enableMotion = enabled;
  }

  /**
   * Request a transition to `name`. Resolves when that destination is reached.
   * Going to the already-active scene (while idle) resolves immediately.
   */
  to(name: string): Promise<void> {
    if (this.disposed) return Promise.reject(new Error("TransitionEngine disposed"));
    if (!this.sceneManager.has(name)) {
      return Promise.reject(new Error(`TransitionEngine: unknown scene "${name}"`));
    }

    if (!this.transitioning) {
      if (this.sceneManager.activeSceneName === name) return Promise.resolve();
      return new Promise<void>((resolve) => {
        this.activeResolvers.push(resolve);
        this.begin(name);
      });
    }

    // Mid-transition: either reinforce the current target or queue a new one.
    return new Promise<void>((resolve) => {
      if (name === this.targetName) {
        this.activeResolvers.push(resolve);
      } else {
        this.pendingName = name;
        this.pendingResolvers.push(resolve);
      }
    });
  }

  /** Advance the transition. Call once per frame from the Ticker. */
  update(dt: number): void {
    if (!this.transitioning || this.tween === null) return;

    this.tween.update(dt);
    this.easedProgress = this.tween.value;
    const rawT = this.tween.progress;

    if (!this.swapped && rawT >= this.swapAt) {
      this.performSwap();
    }

    this.events.emit("progress", { progress: this.easedProgress, phase: this.phase });

    if (this.tween.isComplete) {
      this.finish();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.events.clear();
    this.activeResolvers = [];
    this.pendingResolvers = [];
    this.tween = null;
  }

  // --- internals ---

  private begin(name: string): void {
    this.fromName = this.sceneManager.activeSceneName;
    this.targetName = name;
    this.swapped = false;
    this.transitioning = true;
    this.easedProgress = 0;

    const duration = this.enableMotion ? this.duration : 0;
    this.tween = new Tween({ from: 0, to: 1, duration, easing: this.easing });

    this.events.emit("start", { from: this.fromName, to: name });

    // Instant path: a zero-duration tween completes on the first update; drive
    // one synthetic tick so callers needn't wait a frame for reduced-motion.
    if (duration === 0) this.update(0);
  }

  private performSwap(): void {
    this.swapped = true;
    const to = this.targetName as string;
    // Activation may be async (scene init / asset warm-up). We mark swapped
    // immediately so it fires once; the SceneManager flips active when ready.
    void this.sceneManager.activate(to).catch(() => {
      /* errors surface via SceneManager; transition visual still completes */
    });
    this.events.emit("swap", { from: this.fromName, to });
  }

  private finish(): void {
    const to = this.targetName as string;
    if (!this.swapped) this.performSwap(); // guard: ensure swap happened
    this.transitioning = false;
    this.tween = null;
    this.easedProgress = 1;
    this.events.emit("complete", { to });

    const resolvers = this.activeResolvers;
    this.activeResolvers = [];
    for (const resolve of resolvers) resolve();

    // Run any queued retarget request.
    if (this.pendingName !== null) {
      const next = this.pendingName;
      const nextResolvers = this.pendingResolvers;
      this.pendingName = null;
      this.pendingResolvers = [];

      if (next === this.sceneManager.activeSceneName) {
        for (const resolve of nextResolvers) resolve();
      } else {
        this.activeResolvers = nextResolvers;
        this.begin(next);
      }
    }
  }
}
