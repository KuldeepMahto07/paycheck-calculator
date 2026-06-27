import { describe, expect, it } from "bun:test";
import {
  type DeviceCapabilities,
  recommendSettings,
  selectQualityTier,
  SSR_CAPABILITIES,
} from "../DeviceProfiler.js";

const caps = (overrides: Partial<DeviceCapabilities> = {}): DeviceCapabilities => ({
  ...SSR_CAPABILITIES,
  ...overrides,
});

describe("selectQualityTier", () => {
  it("classifies a high-end desktop as ultra", () => {
    const tier = selectQualityTier(
      caps({
        webgl2: true,
        webgpu: true,
        deviceMemoryGB: 16,
        hardwareConcurrency: 16,
        maxTextureSize: 16384,
      }),
    );
    expect(tier).toBe("ultra");
  });

  it("penalizes mobile even with strong specs", () => {
    const desktop = caps({
      webgl2: true,
      deviceMemoryGB: 8,
      hardwareConcurrency: 8,
      maxTextureSize: 8192,
    });
    const mobile = caps({ ...desktop, isMobile: true });
    // Desktop scores 7 => high. Mobile applies a -3 penalty => 4 => medium.
    expect(selectQualityTier(desktop)).toBe("high");
    expect(selectQualityTier(mobile)).toBe("medium");
  });

  it("classifies a bare/SSR environment as low", () => {
    expect(selectQualityTier(SSR_CAPABILITIES)).toBe("low");
  });
});

describe("recommendSettings", () => {
  it("caps pixelRatio per tier and never exceeds device DPR", () => {
    const low = recommendSettings(caps({ devicePixelRatio: 3 })); // low tier
    expect(low.tier).toBe("low");
    expect(low.pixelRatio).toBe(1);

    const ultra = recommendSettings(
      caps({
        webgl2: true,
        webgpu: true,
        deviceMemoryGB: 16,
        hardwareConcurrency: 16,
        maxTextureSize: 16384,
        devicePixelRatio: 3,
      }),
    );
    expect(ultra.tier).toBe("ultra");
    expect(ultra.pixelRatio).toBe(2); // capped at 2 even though DPR is 3

    const ultraLowDpr = recommendSettings(
      caps({
        webgl2: true,
        webgpu: true,
        deviceMemoryGB: 16,
        hardwareConcurrency: 16,
        maxTextureSize: 16384,
        devicePixelRatio: 1,
      }),
    );
    expect(ultraLowDpr.pixelRatio).toBe(1); // never upsamples beyond device DPR
  });

  it("disables motion when reduced-motion is requested", () => {
    const s = recommendSettings(caps({ prefersReducedMotion: true }));
    expect(s.enableMotion).toBe(false);
  });

  it("honors explicit overrides (e.g. QA forcing a tier / perf mode)", () => {
    const forced = recommendSettings(caps({ webgl2: true }), {
      tier: "low",
      maxParticles: 1234,
    });
    expect(forced.tier).toBe("low");
    expect(forced.maxParticles).toBe(1234);
  });

  it("scales the particle budget with tier", () => {
    const low = recommendSettings(SSR_CAPABILITIES);
    const ultra = recommendSettings(
      caps({
        webgl2: true,
        webgpu: true,
        deviceMemoryGB: 16,
        hardwareConcurrency: 16,
        maxTextureSize: 16384,
      }),
    );
    expect(ultra.maxParticles).toBeGreaterThan(low.maxParticles);
  });
});
