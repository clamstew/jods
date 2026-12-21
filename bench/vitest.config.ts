import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  // Match production library builds: no debug logging, no process.env leaks.
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env.GITHUB_ACTIONS": "undefined",
    "process.env.DEBUG": JSON.stringify("none"),
  },
  resolve: {
    alias: [
      // More-specific subpath first — a bare `jods` string alias can shadow
      // `jods/batch` depending on Vite/Vitest resolve order.
      {
        find: "jods/batch",
        replacement: resolve(__dirname, "../src/batch/index.ts"),
      },
      {
        find: "jods",
        replacement: resolve(__dirname, "../src/index.ts"),
      },
    ],
  },
  test: {
    environment: "node",
    // Avoid the main suite's jsdom setup / src test includes.
    include: [],
    benchmark: {
      include: ["**/*.bench.ts"],
      reporters: ["default"],
    },
  },
});
