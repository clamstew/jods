import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    testTimeout: 20000,
    // The development build of jods/element, which warns about mistakes.
    poolOptions: { forks: { execArgv: ["--conditions=development"] } },
  },
});
