import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

/**
 * Root layout (Server Component). Holds SEO metadata and the DOM scaffold.
 * The heavy WebGL experience is mounted client-side inside the page, so the
 * initial HTML stays light and crawlable.
 */
export const metadata: Metadata = {
  title: "Aether — Interactive WebGL Experience",
  description:
    "An original, engineering-forward WebGL experience: GPU particles, post-processing, and audio-reactive motion.",
  openGraph: {
    title: "Aether",
    description: "An original, engineering-forward WebGL experience.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#05060a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
