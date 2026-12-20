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
    alias: {
      // Benchmark source against the local package, not published dist.
      jods: resolve(__dirname, "../src/index.ts"),
      "jods/batch": resolve(__dirname, "../src/batch/index.ts"),
    },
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
