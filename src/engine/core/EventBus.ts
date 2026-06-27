/**
 * EventBus: a strictly-typed, synchronous publish/subscribe hub.
 *
 * Why a bus (vs. callbacks threaded through constructors):
 *  - Decouples producers from consumers (Dependency Inversion). The renderer
 *    can emit `resize` without knowing who listens.
 *  - One typed surface for cross-system events (quality changes, asset progress,
 *    route transitions) keeps the dependency graph flat and testable.
 *
 * Guarantees:
 *  - Handler errors are isolated: one throwing listener never prevents others
 *    from receiving the event (critical in a render loop).
 *  - `emit` snapshots listeners, so handlers may safely subscribe/unsubscribe
 *    during dispatch without mutating the in-progress iteration.
 */

import type { Unsubscribe } from "./types.js";

/** Map of event name -> payload type. Consumers supply this generic. */
export type EventMap = Record<string, unknown>;

type Handler<P> = (payload: P) => void;

export interface EventBusOptions {
  /** Invoked when a handler throws. Defaults to console.error. */
  readonly onError?: (error: unknown, event: string) => void;
}

export class EventBus<TEvents extends EventMap> {
  private readonly handlers = new Map<keyof TEvents, Set<Handler<unknown>>>();
  private readonly onError: (error: unknown, event: string) => void;

  constructor(options: EventBusOptions = {}) {
    this.onError =
      options.onError ??
      ((error, event) => {
        // eslint-disable-next-line no-console
        console.error(`[EventBus] handler for "${event}" threw:`, error);
      });
  }

  /** Subscribe to an event. Returns an idempotent unsubscribe function. */
  on<K extends keyof TEvents>(event: K, handler: Handler<TEvents[K]>): Unsubscribe {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const erased = handler as Handler<unknown>;
    set.add(erased);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.handlers.get(event)?.delete(erased);
    };
  }

  /** Subscribe for a single dispatch, then auto-unsubscribe. */
  once<K extends keyof TEvents>(event: K, handler: Handler<TEvents[K]>): Unsubscribe {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  /** Remove a specific handler (no-op if not registered). */
  off<K extends keyof TEvents>(event: K, handler: Handler<TEvents[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<unknown>);
  }

  /** Dispatch synchronously to all current subscribers, isolating errors. */
  emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
    const set = this.handlers.get(event);
    if (!set || set.size === 0) return;

    // Snapshot so (un)subscription during dispatch is safe.
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (error) {
        this.onError(error, String(event));
      }
    }
  }

  /** Number of active handlers for an event (useful in tests/diagnostics). */
  listenerCount<K extends keyof TEvents>(event: K): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  /** Remove every handler, optionally for a single event. */
  clear<K extends keyof TEvents>(event?: K): void {
    if (event === undefined) this.handlers.clear();
    else this.handlers.delete(event);
  }
}
