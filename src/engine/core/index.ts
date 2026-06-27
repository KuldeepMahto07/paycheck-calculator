/**
 * Engine Core public surface (Module 1).
 *
 * Framework-agnostic, zero-dependency primitives that every other engine
 * system builds upon: a single authoritative loop (Ticker), its timing source
 * (Clock), a typed event hub (EventBus), and the shared lifecycle contracts.
 */

export { Clock } from "./Clock.js";
export type { ClockOptions, ClockSample } from "./Clock.js";

export { Ticker } from "./Ticker.js";
export type { TickerOptions } from "./Ticker.js";

export { EventBus } from "./EventBus.js";
export type { EventMap, EventBusOptions } from "./EventBus.js";

export {
  createNow,
  createAnimationFrameScheduler,
  isBrowser,
} from "./environment.js";

export { TickPriority } from "./types.js";
export type {
  Disposable,
  Lifecycle,
  TickContext,
  FixedTickContext,
  TickHandler,
  FixedTickHandler,
  Unsubscribe,
  Scheduler,
  NowFn,
} from "./types.js";
