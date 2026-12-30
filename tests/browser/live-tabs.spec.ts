import type { BrowserContext, Page } from "@playwright/test";
import { expect, test, waitReady } from "./helpers";

async function openTab(context: BrowserContext, key: string, how = "key", more = ""): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`/tests/browser/fixtures/live-tab.html?${how}=${key}${more}`);
  await waitReady(page, "__live");
  return page;
}
const newKey = () => `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
/** The texts on the page, in this order. */
const shows = (page: Page, texts: string[]) =>
  expect.poll(() => page.locator("input").evaluateAll((all) => all.map((x) => (x as HTMLInputElement).value))).toEqual(texts);
const add = (page: Page, id: string, text: string) =>
  page.evaluate(([id, text]) => void (window as any).__live.todos.items.push({ id, text }), [id, text]);

for (const from of ["jods/persist", "jods/live"]) test.describe(`${from}: saved on this device, in several tabs (Chromium + dist/)`, () => {
  const open = (context: BrowserContext, key: string, more = "") => openTab(context, key, "key", `&from=${from}${more}`);

  test("what one tab changes is in the other one, and after a reload", async ({ context }) => {
    const key = newKey(), a = await open(context, key), b = await open(context, key);
    await add(a, "x", "tea");
    await shows(b, ["tea"]);
    await b.locator("input").fill("coffee");
    await shows(a, ["coffee"]);
    await a.reload();
    await waitReady(a, "__live");
    await shows(a, ["coffee"]);
    await b.close();
    await shows(await open(context, key), ["coffee"]);
  });

  test("two tabs that write at the same time: both changes stay", async ({ context }) => {
    const key = newKey(), a = await open(context, key), b = await open(context, key);
    await Promise.all([add(a, "a", "from a"), add(b, "b", "from b")]);
    for (const page of [a, b]) await expect(page.locator("input")).toHaveCount(2);
    const [one, two] = await Promise.all([a, b].map((page) => page.locator("input").evaluateAll((all) => all.map((x) => (x as HTMLInputElement).value))));
    expect(two).toEqual(one);
    expect([...one].sort()).toEqual(["from a", "from b"]);
  });

  test("undo takes back what this tab did, not what the other one did", async ({ context }) => {
    const key = newKey(), a = await open(context, key), b = await open(context, key);
    await add(a, "a", "from a");
    await shows(b, ["from a"]);
    await add(b, "b", "from b");
    await shows(a, ["from a", "from b"]);
    await a.evaluate(() => void (window as any).__live.past.undo());
    for (const page of [a, b]) await shows(page, ["from b"]);
    await a.evaluate(() => void (window as any).__live.past.redo());
    for (const page of [a, b]) await shows(page, ["from a", "from b"]);
  });

  test("a tab that is closed right after a change has saved it", async ({ context }) => {
    const key = newKey(), a = await open(context, key);
    await add(a, "x", "last word");
    await a.close();
    await shows(await open(context, key), ["last word"]);
  });

  const signOut = (page: Page) => page.evaluate(() => (localStorage.clear(), location.reload()));

  test("signing out in one tab: with the line of the guide, the other tabs are empty too", async ({ context }) => {
    const key = newKey(), a = await open(context, key, "&leave=1"), b = await open(context, key, "&leave=1");
    await add(a, "x", "secret");
    await shows(b, ["secret"]);
    await b.evaluate(() => void ((window as any).__old = true));
    await signOut(a);
    await b.waitForFunction(() => !(window as any).__old && (window as any).__live?.ready); // it has reloaded too
    await a.waitForTimeout(300);
    for (const page of [b, a]) await expect(page.locator("input")).toHaveCount(0);
    expect(await a.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("secret");
    await waitReady(a, "__live");
    await add(a, "y", "somebody else");
    await shows(b, ["somebody else"]);
  });

  test("signing out in one tab: another one gives nothing back by itself", async ({ context }) => {
    const key = newKey(), a = await open(context, key), b = await open(context, key);
    await add(a, "x", "secret");
    await shows(b, ["secret"]);
    await signOut(a);
    await a.waitForTimeout(500);
    await shows(a, []);
    expect(await a.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("secret");
  });
});

test.describe("jods/live between two pages (Chromium + dist/)", () => {
  test("two pages with a BroadcastChannel, without saving", async ({ context }) => {
    const name = newKey(), a = await openTab(context, name, "channel");
    await add(a, "x", "tea");
    const b = await openTab(context, name, "channel");
    await shows(b, ["tea"]); // it was there before
    await b.locator("input").fill("coffee");
    await shows(a, ["coffee"]);
    expect(await a.evaluate(() => localStorage.length)).toBe(0);
  });
});
