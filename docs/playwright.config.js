// @ts-check
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "html",
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        // GitHub's machines have Chrome, so CI needs no download.
        channel: process.env.CI ? "chrome" : undefined,
        // They have no graphics card. Without this, Chrome refuses WebGL.
        launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    // The built site, because "pnpm start" serves only one language.
    // CI builds it in the step before.
    command: `${process.env.CI ? "" : "pnpm build && "}pnpm serve --port 3000 --no-open`,
    port: 3000,
    timeout: 300000,
    reuseExistingServer: !process.env.CI,
  },
});
