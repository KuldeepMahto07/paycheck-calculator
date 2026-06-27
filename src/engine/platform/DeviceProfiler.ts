/**
 * Device Profiler: detect hardware/feature capabilities and map them to a
 * concrete quality budget the renderer can consume.
 *
 * Architecture note: capability *probing* (impure, touches DOM/WebGL globals)
 * is deliberately separated from tier *selection* and settings *derivation*
 * (pure functions). This keeps the decision logic fully unit-testable without a
 * browser — you feed it a capabilities object and assert the chosen budget.
 */

import { clamp } from "../math/scalar.js";

export type QualityTier = "low" | "medium" | "high" | "ultra";

export interface DeviceCapabilities {
  readonly webgl2: boolean;
  readonly webgpu: boolean;
  /** Max 2D texture dimension reported by the GL context. */
  readonly maxTextureSize: number;
  /** navigator.deviceMemory in GB, or null if unavailable. */
  readonly deviceMemoryGB: number | null;
  /** navigator.hardwareConcurrency (logical cores). */
  readonly hardwareConcurrency: number;
  readonly isMobile: boolean;
  readonly prefersReducedMotion: boolean;
  /** Raw window.devicePixelRatio. */
  readonly devicePixelRatio: number;
}

export interface QualitySettings {
  readonly tier: QualityTier;
  /** Capped render pixel ratio (never exceeds the device DPR). */
  readonly pixelRatio: number;
  readonly msaaSamples: number;
  readonly shadowMapSize: number;
  readonly maxParticles: number;
  readonly postProcessing: boolean;
  /** False when reduced motion is requested; systems should hold still. */
  readonly enableMotion: boolean;
}

/** Conservative capabilities used during SSR or when probing is impossible. */
export const SSR_CAPABILITIES: DeviceCapabilities = {
  webgl2: false,
  webgpu: false,
  maxTextureSize: 2048,
  deviceMemoryGB: null,
  hardwareConcurrency: 4,
  isMobile: false,
  prefersReducedMotion: false,
  devicePixelRatio: 1,
};

/**
 * Score capabilities and bucket into a tier. Pure & deterministic.
 * The scoring is intentionally simple and transparent so it is easy to tune.
 */
export function selectQualityTier(caps: DeviceCapabilities): QualityTier {
  let score = 0;

  if (caps.webgl2) score += 2;
  if (caps.webgpu) score += 2;

  if (caps.deviceMemoryGB !== null) {
    if (caps.deviceMemoryGB >= 8) score += 2;
    else if (caps.deviceMemoryGB >= 4) score += 1;
  }

  if (caps.hardwareConcurrency >= 8) score += 2;
  else if (caps.hardwareConcurrency >= 4) score += 1;

  if (caps.maxTextureSize >= 16384) score += 2;
  else if (caps.maxTextureSize >= 8192) score += 1;

  // Mobile GPUs are bandwidth/thermal limited even when specs look strong.
  if (caps.isMobile) score -= 3;

  if (score >= 8) return "ultra";
  if (score >= 5) return "high";
  if (score >= 2) return "medium";
  return "low";
}

const TIER_PIXEL_RATIO_CAP: Record<QualityTier, number> = {
  low: 1,
  medium: 1.5,
  high: 2,
  ultra: 2,
};

const TIER_BUDGET: Record<QualityTier, Omit<QualitySettings, "tier" | "pixelRatio" | "enableMotion">> = {
  low: { msaaSamples: 0, shadowMapSize: 0, maxParticles: 20_000, postProcessing: false },
  medium: { msaaSamples: 0, shadowMapSize: 1024, maxParticles: 100_000, postProcessing: true },
  high: { msaaSamples: 2, shadowMapSize: 2048, maxParticles: 500_000, postProcessing: true },
  ultra: { msaaSamples: 4, shadowMapSize: 4096, maxParticles: 1_500_000, postProcessing: true },
};

/**
 * Derive a concrete render budget from capabilities, with optional overrides
 * (e.g. a user "performance mode" toggle or a forced tier for QA). Pure.
 */
export function recommendSettings(
  caps: DeviceCapabilities,
  overrides: Partial<QualitySettings> = {},
): QualitySettings {
  const tier = overrides.tier ?? selectQualityTier(caps);
  const budget = TIER_BUDGET[tier];

  // Never request more pixels than the device actually has; cap per tier to
  // bound fill-rate cost (the #1 cause of GPU-bound jank on hi-DPI screens).
  const cappedRatio = clamp(caps.devicePixelRatio, 1, TIER_PIXEL_RATIO_CAP[tier]);

  const base: QualitySettings = {
    tier,
    pixelRatio: cappedRatio,
    msaaSamples: budget.msaaSamples,
    shadowMapSize: budget.shadowMapSize,
    maxParticles: budget.maxParticles,
    postProcessing: budget.postProcessing,
    enableMotion: !caps.prefersReducedMotion,
  };

  return { ...base, ...overrides };
}

/** Optional environment injection for probing (enables headless testing). */
export interface ProbeEnvironment {
  readonly navigator?: NavigatorLike;
  readonly window?: Pick<Window, "devicePixelRatio" | "matchMedia">;
  /** Factory returning a WebGL2 (or WebGL1) context, or null when unsupported. */
  readonly createGL?: () => WebGL2RenderingContext | WebGLRenderingContext | null;
  readonly hasWebGPU?: boolean;
}

/**
 * Minimal structural view of `navigator`, including the non-standard
 * `deviceMemory`/`gpu` fields that the lib DOM types omit. Declaring it here
 * lets us read them type-safely without `any`.
 */
type NavigatorLike = Pick<Navigator, "hardwareConcurrency" | "userAgent"> & {
  deviceMemory?: number;
  gpu?: unknown;
};

/**
 * Probe real capabilities from the environment. Impure by nature; guarded so it
 * returns {@link SSR_CAPABILITIES} when globals are missing (server, worker).
 */
export function probeCapabilities(env: ProbeEnvironment = {}): DeviceCapabilities {
  const nav: NavigatorLike | undefined =
    env.navigator ?? (typeof navigator !== "undefined" ? navigator : undefined);
  const win = env.window ?? (typeof window !== "undefined" ? window : undefined);

  if (!nav || !win) return SSR_CAPABILITIES;

  const gl = (env.createGL ?? defaultCreateGL)();
  const webgl2 = isWebGL2(gl);
  const maxTextureSize = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 2048;

  const reducedMotion =
    typeof win.matchMedia === "function"
      ? win.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  const ua = nav.userAgent ?? "";
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);

  // Dispose the probe context immediately to avoid leaking a GL context.
  if (gl) {
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
  }

  return {
    webgl2,
    webgpu: env.hasWebGPU ?? typeof nav.gpu !== "undefined",
    maxTextureSize,
    deviceMemoryGB: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    hardwareConcurrency: nav.hardwareConcurrency ?? 4,
    isMobile,
    prefersReducedMotion: reducedMotion,
    devicePixelRatio: win.devicePixelRatio ?? 1,
  };
}

function defaultCreateGL(): WebGL2RenderingContext | WebGLRenderingContext | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  return (
    canvas.getContext("webgl2") ??
    (canvas.getContext("webgl") as WebGLRenderingContext | null) ??
    null
  );
}

function isWebGL2(
  gl: WebGL2RenderingContext | WebGLRenderingContext | null,
): gl is WebGL2RenderingContext {
  return typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
}
