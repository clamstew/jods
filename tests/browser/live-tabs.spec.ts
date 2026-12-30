import type { BrowserContext, Page } from "@playwright/test";
import { expect, test, waitReady } from "./helpers";

async function openTab(context: BrowserContext, key: string, how = "key"): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`/tests/browser/fixtures/live-tab.html?${how}=${key}`);
  await waitReady(page, "__live");
  return page;
}
const newKey = () => `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
/** The texts on the page, in this order. */
const shows = (page: Page, texts: string[]) =>
  expect.poll(() => page.locator("input").evaluateAll((all) => all.map((x) => (x as HTMLInputElement).value))).toEqual(texts);
const add = (page: Page, id: string, text: string) =>
  page.evaluate(([id, text]) => void (window as any).__live.todos.items.push({ id, text }), [id, text]);

test.describe("jods/live: saved on this device, in several tabs (Chromium + dist/)", () => {
  test("what one tab changes is in the other one, and after a reload", async ({ context }) => {
    const key = newKey(), a = await openTab(context, key), b = await openTab(context, key);
    await add(a, "x", "tea");
    await shows(b, ["tea"]);
    await b.locator("input").fill("coffee");
    await shows(a, ["coffee"]);
    await a.reload();
    await waitReady(a, "__live");
    await shows(a, ["coffee"]);
    await b.close();
    await shows(await openTab(context, key), ["coffee"]);
  });

  test("two tabs that write at the same time: both changes stay", async ({ context }) => {
    const key = newKey(), a = await openTab(context, key), b = await openTab(context, key);
    await Promise.all([add(a, "a", "from a"), add(b, "b", "from b")]);
    for (const page of [a, b]) await expect(page.locator("input")).toHaveCount(2);
    const [one, two] = await Promise.all([a, b].map((page) => page.locator("input").evaluateAll((all) => all.map((x) => (x as HTMLInputElement).value))));
    expect(two).toEqual(one);
    expect([...one].sort()).toEqual(["from a", "from b"]);
  });

  test("undo takes back what this tab did, not what the other one did", async ({ context }) => {
    const key = newKey(), a = await openTab(context, key), b = await openTab(context, key);
    await add(a, "a", "from a");
    await shows(b, ["from a"]);
    await add(b, "b", "from b");
    await shows(a, ["from a", "from b"]);
    await a.evaluate(() => void (window as any).__live.past.undo());
    for (const page of [a, b]) await shows(page, ["from b"]);
    await a.evaluate(() => void (window as any).__live.past.redo());
    for (const page of [a, b]) await shows(page, ["from a", "from b"]);
  });

  test("two pages with a BroadcastChannel, without saving", async ({ context }) => {
    const name = newKey(), a = await openTab(context, name, "channel");
    await add(a, "x", "tea");
    const b = await openTab(context, name, "channel");
    await shows(b, ["tea"]); // it was there before
    await b.locator("input").fill("coffee");
    await shows(a, ["coffee"]);
    expect(await a.evaluate(() => localStorage.length)).toBe(0);
  });

  test("a tab that is closed right after a change has saved it", async ({ context }) => {
    const key = newKey(), a = await openTab(context, key);
    await add(a, "x", "last word");
    await a.close();
    await shows(await openTab(context, key), ["last word"]);
  });
});
