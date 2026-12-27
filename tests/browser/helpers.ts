import { test as base, expect, type Page } from "@playwright/test";

/** Fail a test when any page in its browser context reports an unexpected error. */
export const test = base.extend<{ browserErrors: void }>({
  browserErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      const watch = (page: Page) => {
        page.on("pageerror", (error) => {
          errors.push(`pageerror: ${error.stack || error.message}`);
        });
        page.on("console", (message) => {
          if (message.type() === "error") {
            const location = message.location();
            const where = location.url ? ` (${location.url}:${location.lineNumber})` : "";
            errors.push(`console.error: ${message.text()}${where}`);
          }
        });
      };
      context.pages().forEach(watch);
      context.on("page", watch);
      await use();
      context.off("page", watch);
      expect(errors, "Unexpected browser errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Wait until a fixture sets window[flag].ready = true. */
export async function waitReady(page: Page, flag = "__ready") {
  await page.waitForFunction((name) => {
    const w = window as unknown as Record<string, { ready?: boolean }>;
    return !!w[name]?.ready;
  }, flag);
}

export async function openShell(page: Page) {
  await page.goto("/tests/browser/fixtures/shell.html");
  await page.waitForFunction(() => !!document.querySelector('script[type="importmap"]'));
}
