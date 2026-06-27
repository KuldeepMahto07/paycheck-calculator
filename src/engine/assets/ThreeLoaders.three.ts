/**
 * Three.js loader adapters implementing the renderer-agnostic `Loader<T>`.
 *
 * Imports `three` (+ examples loaders); type-checks/runs only after
 * `npm install` (excluded via `**/*.three.ts`). Each adapter bridges Three's
 * callback-style loaders to our promise + progress-ratio + AbortSignal contract.
 */

import { type Texture, TextureLoader } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { WebGLRenderer } from "three";
import type { Loader } from "./AssetManager.js";

function toRatio(event: ProgressEvent): number {
  return event.lengthComputable && event.total > 0 ? event.loaded / event.total : 0;
}

/** Loads image textures. */
export function createTextureLoader(): Loader<Texture> {
  const loader = new TextureLoader();
  return {
    load(url, onProgress) {
      return new Promise<Texture>((resolve, reject) => {
        loader.load(
          url,
          (texture) => resolve(texture),
          (event) => onProgress?.(toRatio(event)),
          (error) => reject(error),
        );
      });
    },
  };
}

/** Loads glTF/GLB models. */
export function createGLTFLoader(): Loader<GLTF> {
  const loader = new GLTFLoader();
  return {
    load(url, onProgress) {
      return new Promise<GLTF>((resolve, reject) => {
        loader.load(
          url,
          (gltf) => resolve(gltf),
          (event) => onProgress?.(toRatio(event)),
          (error) => reject(error),
        );
      });
    },
  };
}

/**
 * Loads KTX2 (GPU-compressed) textures — the right choice for large textures:
 * smaller downloads and far less VRAM than PNG/JPG. Requires the transcoder.
 */
export function createKTX2Loader(renderer: WebGLRenderer, transcoderPath = "/basis/"): Loader<Texture> {
  const loader = new KTX2Loader().setTranscoderPath(transcoderPath).detectSupport(renderer);
  return {
    load(url, onProgress) {
      return new Promise<Texture>((resolve, reject) => {
        loader.load(
          url,
          (texture) => resolve(texture),
          (event) => onProgress?.(toRatio(event)),
          (error) => reject(error),
        );
      });
    },
  };
}
