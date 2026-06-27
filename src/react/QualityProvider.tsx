"use client";

/**
 * QualityProvider: probes device capabilities once on the client and exposes a
 * concrete render budget (pixel ratio, particle count, post toggle, reduced
 * motion) to the tree. SSR renders with conservative defaults, then upgrades
 * after hydration — so the first paint is safe and fast on any device.
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  probeCapabilities,
  recommendSettings,
  SSR_CAPABILITIES,
  type QualitySettings,
} from "@/engine/platform";

const QualityContext = createContext<QualitySettings>(recommendSettings(SSR_CAPABILITIES));

export function QualityProvider({ children }: { children: ReactNode }) {
  // useMemo (not state+effect) keeps it allocation-stable; probing is cheap and
  // synchronous. On the server `probeCapabilities` returns SSR defaults.
  const settings = useMemo<QualitySettings>(() => {
    if (typeof window === "undefined") return recommendSettings(SSR_CAPABILITIES);
    return recommendSettings(probeCapabilities());
  }, []);

  return <QualityContext.Provider value={settings}>{children}</QualityContext.Provider>;
}

/** Read the resolved quality budget anywhere in the tree. */
export function useQuality(): QualitySettings {
  return useContext(QualityContext);
}

/** Convenience: whether motion should play (reduced-motion aware). */
export function useMotionEnabled(): boolean {
  return useQuality().enableMotion;
}
