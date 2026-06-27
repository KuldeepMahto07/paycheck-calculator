/**
 * Uniforms: a typed wrapper over the `{ name: { value } }` shape renderers
 * expect. Gives compile-time key/value safety and a single object identity to
 * hand to a material, while keeping the engine renderer-agnostic.
 */

export type UniformRecord = Record<string, unknown>;

/** The `{ value }` boxing renderers (e.g. Three.js) consume. */
export type RawUniforms<T extends UniformRecord> = {
  [K in keyof T]: { value: T[K] };
};

export class Uniforms<T extends UniformRecord> {
  private readonly store: RawUniforms<T>;

  constructor(initial: T) {
    const store = {} as RawUniforms<T>;
    for (const key of Object.keys(initial) as Array<keyof T>) {
      store[key] = { value: initial[key] };
    }
    this.store = store;
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.store[key].value;
  }

  set<K extends keyof T>(key: K, value: T[K]): void {
    this.store[key].value = value;
  }

  /** The boxed object to pass to a material's `uniforms`. Stable identity. */
  get raw(): RawUniforms<T> {
    return this.store;
  }
}
