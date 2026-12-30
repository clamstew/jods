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

for (const from of ["jods/persist", "jods/live"]) test.describe(`${from}: saved on this device, in several tabs`, () => {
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

  test("Back to a page that was left: it has what was changed on the other page", async ({ context, browserName }) => {
    const key = newKey(), page = await open(context, key);
    await add(page, "a", "on the first page");
    await page.evaluate(() => addEventListener("pageshow", (e) => void ((window as any).__kept = e.persisted)));
    await page.goto(page.url() + "&page=2");
    await waitReady(page, "__live");
    await add(page, "b", "on the second page");
    await page.evaluate(() => void setTimeout(() => history.back())); // page.goBack() waits for a `load`, and a page that was kept has none
    await page.waitForFunction(() => !location.search.includes("page=2") && (window as any).__live?.ready);
    await shows(page, ["on the first page", "on the second page"]);
    // Chromium had kept the page as it was, and tells it then what was saved meanwhile. Firefox and Safari do not tell: there jods has
    // to look itself. The builds that Playwright has of them keep no page, so that is in the unit tests (`back()` in helpers/device.ts)
    if (browserName === "chromium") expect(await page.evaluate(() => (window as any).__kept)).toBe(true);
  });

  test("a device that is full: all works, it says that it is not saved, and it is saved when there is room again", async ({ context }) => {
    await context.addInitScript(() => void (console.error = (...said: unknown[]) => ((window as any).__said ||= []).push(said.join(" "))));
    const long = "it is full ".repeat(30); // jods/live makes room for a short one, by putting its lines together
    const key = newKey(), a = await open(context, key), saves = () => a.evaluate(() => (window as any).__live.saved.open);
    await add(a, "a", "before");
    await a.evaluate(() => {
      for (let size = 2 ** 23, n = 0; size >= 1; size /= 2)
        try {
          for (;;) localStorage.setItem("full" + n++, "x".repeat(size));
        } catch {
          // a smaller one can still have room
        }
    });
    await add(a, "b", long);
    await shows(a, ["before", long]);
    expect(await saves()).toBe(false);
    expect(await a.evaluate(() => (window as any).__said.join())).toMatch(/^\[jods\] "live-\S+ (is not|cannot be) saved/);
    await shows(await open(context, key), ["before"]);
    await a.evaluate(() => Object.keys(localStorage).forEach((name) => name.startsWith("full") && localStorage.removeItem(name)));
    await add(a, "c", "room again");
    await shows(a, ["before", long, "room again"]);
    expect(await saves()).toBe(true);
    await shows(await open(context, key), ["before", long, "room again"]);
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

test.describe("jods/live between two pages", () => {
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
