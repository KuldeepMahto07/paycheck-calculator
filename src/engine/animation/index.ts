/**
 * Animation public surface (Module 9a — framework-agnostic core).
 * GSAP integration (Module 9b) will adapt these to GSAP timelines where richer
 * sequencing is needed; the core stays dependency-free and testable.
 */

export { Tween } from "./Tween.js";
export type { TweenOptions } from "./Tween.js";
export { Timeline } from "./Timeline.js";
export type { TimelineOptions } from "./Timeline.js";
