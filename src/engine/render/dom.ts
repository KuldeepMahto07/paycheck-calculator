/**
 * Browser glue for RendererSurface. Uses only standard DOM APIs (ResizeObserver,
 * canvas events) — no renderer dependency — so it still type-checks offline.
 * Kept separate from RendererSurface so the core logic stays environment-free.
 */

import type { RendererSurface } from "./RendererSurface.js";
import type { ResizeSource, Size } from "./types.js";

/** Wrap a ResizeObserver into a `ResizeSource`, emitting the initial size. */
export function createElementResizeSource(element: HTMLElement): ResizeSource {
  return {
    observe(callback: (size: Size) => void): () => void {
      const emit = (): void => {
        const rect = element.getBoundingClientRect();
        callback({ width: rect.width, height: rect.height });
      };

      // Emit current size synchronously so the surface is sized before first paint.
      emit();

      const observer = new ResizeObserver(() => emit());
      observer.observe(element);
      return () => observer.disconnect();
    },
  };
}

/**
 * Wire canvas context-loss events into a surface. Returns an unsubscribe fn.
 * Prevents the browser's default (which permanently kills the context) so the
 * GPU can restore it, then notifies the surface to rebuild state.
 */
export function attachContextLossHandlers(
  canvas: HTMLCanvasElement,
  surface: RendererSurface,
): () => void {
  const onLost = (event: Event): void => {
    event.preventDefault();
    surface.notifyContextLost();
  };
  const onRestored = (): void => {
    surface.notifyContextRestored();
  };

  canvas.addEventListener("webglcontextlost", onLost, false);
  canvas.addEventListener("webglcontextrestored", onRestored, false);

  return () => {
    canvas.removeEventListener("webglcontextlost", onLost, false);
    canvas.removeEventListener("webglcontextrestored", onRestored, false);
  };
}
