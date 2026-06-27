/**
 * Scene contracts. A "scene" is any self-contained unit with a lifecycle
 * (a hero, an about section, a case study). The SceneManager owns transitions
 * between them. Renderer-agnostic so it is unit-testable.
 */

import type { Lifecycle } from "../core/types.js";

export interface Scene extends Lifecycle {
  /** Unique, stable identifier used to activate the scene. */
  readonly name: string;
}

export interface SceneManagerEvents extends Record<string, unknown> {
  /** Emitted after a scene becomes active. */
  activated: { name: string };
  /** Emitted after a scene is deactivated. */
  deactivated: { name: string };
}
