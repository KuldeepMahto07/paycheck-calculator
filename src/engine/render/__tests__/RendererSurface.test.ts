import { describe, expect, it, mock } from "bun:test";
import { RendererSurface } from "../RendererSurface.js";
import type { RenderBackend, ResizeSource, Size } from "../types.js";

/** Minimal fake backend that records the resize calls it receives. */
function makeFakeBackend() {
  const calls: Array<{ w: number; h: number; pr: number }> = [];
  const disposed = mock(() => {});
  const backend: RenderBackend = {
    canvas: {} as HTMLCanvasElement,
    resize: (w, h, pr) => {
      calls.push({ w, h, pr });
    },
    dispose: disposed,
  };
  return { backend, calls, disposed };
}

describe("RendererSurface", () => {
  it("caps pixel ratio to maxPixelRatio regardless of device DPR", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, maxPixelRatio: 2, devicePixelRatio: 3 });
    surface.setSize(800, 600);
    expect(calls.at(-1)).toEqual({ w: 800, h: 600, pr: 2 });
    expect(surface.pixelRatio).toBe(2);
  });

  it("never upsamples beyond device DPR", () => {
    const { backend } = makeFakeBackend();
    const surface = new RendererSurface({ backend, maxPixelRatio: 2, devicePixelRatio: 1 });
    surface.setSize(800, 600);
    expect(surface.pixelRatio).toBe(1);
  });

  it("applies resolutionScale for dynamic resolution", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, maxPixelRatio: 2, devicePixelRatio: 2 });
    surface.setSize(1000, 500);
    surface.setResolutionScale(0.5);
    const last = calls.at(-1)!;
    expect(last.pr).toBeCloseTo(1, 6); // 2 (capped dpr) * 0.5
  });

  it("emits a resize event with computed drawing-buffer dimensions", () => {
    const { backend } = makeFakeBackend();
    const surface = new RendererSurface({ backend, maxPixelRatio: 2, devicePixelRatio: 2 });
    const onResize = mock(() => {});
    surface.events.on("resize", onResize);
    surface.setSize(640, 480);
    expect(onResize).toHaveBeenCalledWith({
      width: 640,
      height: 480,
      pixelRatio: 2,
      drawingBufferWidth: 1280,
      drawingBufferHeight: 960,
    });
  });

  it("does not resize the backend while the context is lost", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, devicePixelRatio: 1 });
    surface.setSize(800, 600);
    const countBefore = calls.length;
    surface.notifyContextLost();
    surface.setSize(1024, 768);
    expect(calls.length).toBe(countBefore); // suppressed during loss
    expect(surface.isContextLost).toBe(true);
  });

  it("re-applies size when the context is restored", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, devicePixelRatio: 1 });
    surface.setSize(800, 600);
    surface.notifyContextLost();
    surface.setSize(1024, 768); // suppressed
    surface.notifyContextRestored();
    expect(calls.at(-1)).toEqual({ w: 1024, h: 768, pr: 1 });
    expect(surface.isContextLost).toBe(false);
  });

  it("ignores zero-area sizes (e.g. display:none containers)", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, devicePixelRatio: 1 });
    surface.setSize(0, 0);
    expect(calls.length).toBe(0);
  });

  it("connectResize subscribes and disposes the subscription", () => {
    const { backend, calls } = makeFakeBackend();
    const surface = new RendererSurface({ backend, devicePixelRatio: 1 });
    const unobserve = mock(() => {});
    let push: ((s: Size) => void) | null = null;
    const source: ResizeSource = {
      observe: (cb) => {
        push = cb;
        cb({ width: 320, height: 240 }); // initial
        return unobserve;
      },
    };
    surface.connectResize(source);
    expect(calls.at(-1)).toEqual({ w: 320, h: 240, pr: 1 });
    push!({ width: 400, height: 300 });
    expect(calls.at(-1)).toEqual({ w: 400, h: 300, pr: 1 });
    surface.dispose();
    expect(unobserve).toHaveBeenCalledTimes(1);
  });
});
