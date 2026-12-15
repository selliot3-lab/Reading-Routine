import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // Next.js sets jsx: "preserve" for the app build. Tests import the PDF renderer, which needs a JSX transform.
  // Vite 8 uses Oxc for TSX. Tests import the PDF renderer, so JSX must use the automatic runtime.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
