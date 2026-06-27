// Component test (Vitest + jsdom). Run with `npm run test:rtl`.
// Named `*.rtl.tsx` so the Bun engine-test runner ignores it.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QualityProvider, useQuality } from "../QualityProvider";

function Probe() {
  const q = useQuality();
  return <span data-testid="tier">{q.tier}</span>;
}

describe("QualityProvider", () => {
  it("provides a resolved quality tier to consumers", () => {
    render(
      <QualityProvider>
        <Probe />
      </QualityProvider>,
    );
    // jsdom has no real GPU, so it resolves to a conservative tier.
    const tier = screen.getByTestId("tier").textContent;
    expect(["low", "medium", "high", "ultra"]).toContain(tier);
  });
});
