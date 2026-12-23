import { defineConfig } from "vitest/config";
import solid from "vite-plugin-solid";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  // The refresh runtime is only for development, and its path breaks on Windows.
  plugins: [solid({ hot: false }), tsconfigPaths()],
  resolve: { conditions: ["development", "browser"] },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"] },
});
