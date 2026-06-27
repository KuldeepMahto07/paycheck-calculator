/**
 * Scene & camera public surface (Module 4 — framework-agnostic core).
 * The Three.js camera/object wiring lives in `*.three.ts` adapters.
 */

export { CameraRig } from "./CameraRig.js";
export type { CameraRigOptions } from "./CameraRig.js";
export { SceneManager } from "./SceneManager.js";
export type { Scene, SceneManagerEvents } from "./types.js";
