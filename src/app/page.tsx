"use client";

/**
 * Hero page (Module 14): composes the WebGL Experience with an accessible DOM
 * content layer on top. The 3D layer is decorative (aria-hidden); all meaning
 * — heading, nav, copy — lives in real, crawlable, focusable DOM.
 */

import { useEffect, useMemo } from "react";
import { AssetManager } from "@/engine/assets";
import { Cursor } from "@/react/Cursor";
import { ErrorBoundary } from "@/react/ErrorBoundary";
import { Experience } from "@/react/Experience";
import { Loader } from "@/react/Loader";
import { QualityProvider } from "@/react/QualityProvider";

export default function Page() {
  // A real build would register textures/models here; with none, the manager
  // completes immediately and the loader fades — demonstrating the wiring.
  const assets = useMemo(() => new AssetManager({ loaders: {} }), []);
  useEffect(() => {
    void assets.start();
    return () => assets.dispose();
  }, [assets]);

  return (
    <QualityProvider>
      <Loader manager={assets} />

      {/* Decorative WebGL layer. */}
      <div aria-hidden="true">
        <ErrorBoundary>
          <Experience />
        </ErrorBoundary>
      </div>

      <Cursor />

      {/* Content layer (semantic, above the canvas). */}
      <main
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "clamp(1.5rem, 4vw, 3rem)",
          pointerEvents: "none",
        }}
      >
        <nav style={{ display: "flex", justifyContent: "space-between", pointerEvents: "auto" }}>
          <span style={{ fontWeight: 700, letterSpacing: "0.18em" }}>AETHER</span>
          <ul style={{ display: "flex", gap: "1.5rem", listStyle: "none", margin: 0, padding: 0 }}>
            <li><a href="#work" style={linkStyle}>Work</a></li>
            <li><a href="#about" style={linkStyle}>About</a></li>
            <li><a href="#contact" style={linkStyle}>Contact</a></li>
          </ul>
        </nav>

        <header style={{ maxWidth: "18ch" }}>
          <h1
            style={{
              fontSize: "clamp(2.5rem, 8vw, 6rem)",
              lineHeight: 0.95,
              letterSpacing: "-0.03em",
              margin: 0,
            }}
          >
            Engineering motion for the web.
          </h1>
          <p style={{ color: "var(--muted)", maxWidth: "42ch", marginTop: "1.25rem" }}>
            GPU particle fields, frame-rate-independent motion, and adaptive
            quality — built on a renderer-agnostic, fully-tested engine core.
          </p>
        </header>

        <footer style={{ color: "var(--muted)", fontSize: 12 }}>
          Scroll-ready · Audio-reactive · Reduced-motion aware
        </footer>
      </main>
    </QualityProvider>
  );
}

const linkStyle = { color: "var(--fg)", textDecoration: "none", opacity: 0.8 } as const;
