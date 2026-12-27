import type { Page } from "@playwright/test";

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
