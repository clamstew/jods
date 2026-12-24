const { defineConfig } = require("playwright/test");

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: (process.env.APP_SPECS ?? "packing,orders,timers").split(",").map((name) => `${name}.spec.js`),
  outputDir: process.env.APP_OUTPUT,
  fullyParallel: true,
  workers: Number(process.env.APP_WORKERS ?? 2),
  retries: 1, // for a slow machine. check.mjs lists what passed only the second time
  timeout: 20_000,
  expect: { timeout: 4_000 },
  reporter: [["json", { outputFile: process.env.APP_REPORT }], ["line"]],
  use: { actionTimeout: 4_000, navigationTimeout: 8_000 },
});
