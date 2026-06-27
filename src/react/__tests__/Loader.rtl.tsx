// Component test (Vitest + jsdom). Run with `npm run test:rtl`.
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssetManager } from "@/engine/assets";
import { Loader } from "../Loader";

describe("Loader", () => {
  it("renders an accessible progressbar and completes", async () => {
    const manager = new AssetManager({ loaders: {} }); // no assets -> completes instantly
    render(<Loader manager={manager} />);

    const bar = screen.getByRole("progressbar", { name: /loading experience/i });
    expect(bar).toBeInTheDocument();

    await manager.start();
    await waitFor(() => {
      expect(bar).toHaveAttribute("aria-valuenow", "100");
    });
  });
});
