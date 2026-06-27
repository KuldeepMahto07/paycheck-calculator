/**
 * Asset management public surface (Module 6 — framework-agnostic core).
 * Concrete Three.js loaders are provided by `*.three.ts` adapters.
 */

export { AssetManager } from "./AssetManager.js";
export type {
  Loader,
  AssetRequest,
  AssetProgress,
  AssetManagerEvents,
  AssetManagerOptions,
} from "./AssetManager.js";
