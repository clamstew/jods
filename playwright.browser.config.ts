import { defineConfig } from "@playwright/test";

const port = Number(process.env.JODS_BROWSER_PORT || 4173);
const host = process.env.JODS_BROWSER_HOST || "127.0.0.1";
const baseURL = `http://${host}:${port}`;
// `pnpm test:browser` runs Chromium. CI runs all three: JODS_BROWSERS="chromium firefox webkit"
const browsers = (process.env.JODS_BROWSERS || "chromium").split(" ") as ("chromium" | "firefox" | "webkit")[];

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.spec.ts",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"]] : [["list"], ["html", { open: "never" }]],
  outputDir: "test-results/browser",
  use: {
    baseURL,
    headless: true,
    trace: "on-first-retry",
  },
  projects: browsers.map((browserName) => ({
    name: browserName,
    use: {
      browserName,
      // The whole browser instead of the small one for tests, because only that one keeps a page in memory for the Back button
      ...(browserName === "chromium" && {
        channel: "chromium",
        launchOptions: { ignoreDefaultArgs: ["--disable-back-forward-cache"] },
      }),
    },
  })),
  webServer: {
    command: `node tests/browser/serve.mjs`,
    url: baseURL,
    timeout: 60_000,
    reuseExistingServer: !process.env.CI,
    env: {
      ...process.env,
      JODS_BROWSER_PORT: String(port),
      JODS_BROWSER_HOST: host,
    },
  },
});
