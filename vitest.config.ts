import { defineConfig } from "vitest/config";

/**
 * Vitest config for the React/component layer (jsdom). The framework-agnostic
 * engine cores are tested with Bun (`bun test`) — see README. This config is
 * for future component/integration tests (React Testing Library) that need a
 * DOM and the `@/` path alias.
 */
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.rtl.tsx"],
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
});
