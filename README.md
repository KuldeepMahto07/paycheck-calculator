# Aether — an engineering-forward WebGL experience

An original, modular real-time engine + a Next.js/React-Three-Fiber experience.
Inspired by the *engineering quality* of studio-grade WebGL sites — **no assets,
shaders, or code copied** from any source. The architecture is built around one
principle:

> **The engine core is renderer-agnostic and framework-agnostic.** All the hard
> logic (timing, motion, particles, post-processing scheduling, asset loading,
> shader composition, audio analysis, transitions) is pure TypeScript with zero
> dependencies, so it is deterministic and **unit-tested headlessly**. Three.js,
> React, and WebAudio sit at the edges as thin adapters.

## Why it's structured this way

- **No React in the hot loop.** React owns DOM/SEO/a11y; R3F's `useFrame`
  provides the single render loop; our cores supply per-frame logic. This is the
  biggest determinant of frame rate and maintainability.
- **Dependency Inversion at every boundary.** The renderer (`RenderBackend`),
  loaders (`Loader<T>`), GPU targets (`RenderTargetFactory`), time source, and
  frame scheduler are all injected — which is exactly why the logic is testable
  without a GPU or network.
- **Runtime-isolation conventions:** files named `*.three.ts` (Three.js) and
  `*.web.ts` (browser-only WebAudio) are the only places that touch those
  runtimes, keeping bundles tree-shakeable/SSR-safe and the core portable.

## Quick start

```bash
npm install      # requires network access to the npm registry
npm run dev      # http://localhost:3000
```

## Testing & verification

The engine core is **zero-dependency** and tested with [Bun](https://bun.sh):

```bash
bun test                 # 167 unit tests across the engine cores
npm run typecheck:core   # strict type-check of the renderer-agnostic core
npm run typecheck        # full project type-check (after npm install)
npm run bench            # Ticker dispatch microbenchmark
```

> The component/React layer uses Vitest + jsdom (`npm run test:rtl`) for future
> React Testing Library tests (`*.rtl.test.tsx`).

CI (`.github/workflows/ci.yml`) runs the Bun tests + core type-check on every
push, and a separate job does the full Next.js typecheck + build.

## Architecture map

```
src/engine/                 framework-agnostic, unit-tested cores
  core/        Clock, Ticker (fixed+variable step), EventBus, lifecycle
  math/        scalar, easing, damp (frame-rate independent), Spring, Vec3, seeded Random
  platform/    DeviceProfiler (capabilities -> quality tier/budget)
  render/      RendererSurface, RenderGraph (ping-pong), RenderTargetPool   (+ *.three.ts)
  assets/      AssetManager (priority + concurrency + weighted progress)    (+ *.three.ts)
  shaders/     ShaderChunkRegistry (#include + cycles), builder, Uniforms    (+ *.three.ts)
  input/       PointerSignal (smoothed pointer + velocity + idle)
  animation/   Tween + Timeline (seekable)
  scene/       CameraRig (parallax/breathing), SceneManager                  (+ *.three.ts)
  particles/   ParticleSystem (SoA, deterministic, forces)                   (+ *.three.ts)
  transition/  TransitionEngine (route cross-fade state machine)
  audio/       FrequencyAnalyser (bands/beat)                                (+ *.web.ts)

src/react/                  React/R3F bindings (run in browser)
  QualityProvider, Experience (Canvas), CameraController, ParticleField,
  Cursor, Loader, ErrorBoundary
src/app/                    Next.js App Router (layout, page, globals)
```

## Performance notes (measured in-sandbox)

- Ticker dispatch overhead: **~0.9µs/frame** at 100 subscribers.
- CPU particle simulation: **~4.3ms/frame for 50k** particles with 3 forces
  (≈26% of a 60fps budget); ~150k is the point to move to a GPGPU backend.
- Zero per-frame allocations in `Vec3`, `CameraRig`, and `ParticleSystem` hot paths.

## Accessibility & resilience

- Content lives in semantic DOM; the canvas is `aria-hidden`.
- `prefers-reduced-motion` collapses parallax, breathing, and transitions to a
  still framing (CSS safety net + engine-level flags).
- An `ErrorBoundary` keeps content available if WebGL fails.
- Quality auto-scales to the device (pixel-ratio cap, particle budget, post toggle).

## License / attribution

Original implementation. No third-party assets, shaders, models, textures, or
code were copied. Engineering approaches were informed by publicly available
write-ups about production WebGL practice.
