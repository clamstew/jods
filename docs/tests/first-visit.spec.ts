import { expect, test, type Page } from "@playwright/test";

// What a visitor meets while the page is still arriving.

const objects = (page: Page) => page.getByTestId("duck-objects");

/** Holds back the files that match, until the returned function is called. */
async function hold(page: Page, files: RegExp) {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(files, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

for (const path of ["/", "/guides/web-components"]) {
  test(`everything comes from the site itself, also the three fonts: ${path}`, async ({ page, baseURL }) => {
    const elsewhere: string[] = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) elsewhere.push(request.url());
    });
    await page.goto(path);
    const loaded = () =>
      page.evaluate(() =>
        Array.from(document.fonts as unknown as Iterable<FontFace>).filter((font) => font.status === "loaded" && !/Arial|Roboto/.test(font.family)).map((font) => font.family.replaceAll('"', "")).sort()
      );
    await expect.poll(loaded).toEqual(["Baloo", "JetBrains Mono", "Nunito"]);
    expect(elsewhere).toEqual([]);
    // The two preloaded files are the ones that the CSS asks for. Otherwise they load twice.
    const files = await page.evaluate(() =>
      performance.getEntriesByType("resource").map((entry) => entry.name).filter((name) => name.endsWith(".woff2"))
    );
    expect(files).toHaveLength(3);
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(2);
  });
}

test("the text takes the same room before and after the fonts arrive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const release = await hold(page, /\.woff2$/);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator("html[data-has-hydrated=true]").waitFor();
  const heights = () =>
    page.locator("h1, h2, h3, p, li").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)));
  const before = await heights();
  release();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const after = await heights();
  expect(after).toHaveLength(before.length);
  // A line that breaks at another word changes the height by a whole line.
  expect(after.filter((height, i) => Math.abs(height - before[i]) > 4)).toEqual([]);
});

test.describe("a dark-theme visitor", () => {
  test("gets the dark theme before there is a body to paint", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
      new MutationObserver((_, observer) => {
        if (document.documentElement?.dataset.theme !== "dark") return;
        Object.assign(window, { early: !document.body });
        observer.disconnect();
      }).observe(document, { subtree: true, attributes: true, childList: true });
    });
    await page.goto("/blog");
    expect(await page.evaluate(() => (window as unknown as { early: boolean }).early)).toBe(true);
  });

  test("sees no light code blocks before the script is there", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.route(/assets\/js\//, (route) => route.abort());
    await page.goto("/guides/web-components");
    const colors = await page.locator("article pre").evaluateAll((all) => all.map((pre) => getComputedStyle(pre).backgroundColor));
    expect(new Set(colors)).toEqual(new Set(["rgb(40, 42, 54)"]));
  });
});

test("a picture that does not load leaves no broken-image icon", async ({ page }) => {
  await page.route(/pip-happy-2\.webp|logo\.webp/, (route) => route.abort());
  await page.goto("/");
  const pip = page.locator('[data-scene] image[href*="/pip-"]');
  await expect(pip).toHaveCSS("visibility", "hidden");
  await page.locator("html[data-has-hydrated=true]").waitFor();
  await expect(page.locator(".navbar__brand img")).toHaveCSS("visibility", "hidden");
  // The next picture of the squirrel is fine, so he is back.
  await expect(objects(page)).toContainText("acorns: 3");
  await expect(pip).toHaveCSS("visibility", "visible");
});

test("taps before the script is there count", async ({ page }) => {
  const release = await hold(page, /assets\/js\/main/);
  await page.goto("/", { waitUntil: "commit" });
  await page.getByRole("button", { name: "Hood off", exact: true }).click();
  await page.locator('[data-scene] image[href*="/duck-"]').click();
  await expect(objects(page)).toContainText('hood: true, hoodie: "slate"');
  release();
  await expect(objects(page)).toContainText('hood: false, hoodie: "teal"');
});

test("a tap that wakes React up counts once", async ({ page }) => {
  await page.addInitScript(() => {
    // React starts to listen, and renders a moment later. The tap comes in between.
    const listen = EventTarget.prototype.addEventListener;
    let tapped = false;
    EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest: [never, never]) {
      listen.call(this, type, ...rest);
      if (tapped || type !== "click" || (this as Element).id !== "__docusaurus") return;
      tapped = true;
      queueMicrotask(() => {
        Object.assign(window, { tapped: document.documentElement.dataset.hasHydrated });
        Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "New hoodie")!.click();
      });
    };
  });
  await page.goto("/");
  await expect(objects(page)).toContainText('hoodie: "teal"');
  // A second one would follow at once.
  await page.waitForTimeout(1500);
  await expect(objects(page)).toContainText('hoodie: "teal"');
  expect(await page.evaluate(() => (window as unknown as { tapped: string }).tapped)).toBe("false");
});

test("a tap on the picture does what it does in 3D", async ({ page }) => {
  // This computer draws in software, so the picture stays.
  await page.goto("/");
  await page.locator("html[data-has-hydrated=true]").waitFor();
  await page.locator('[data-scene] image[href*="/pip-"]').click();
  await expect(objects(page)).toContainText("acorns: 3");
  await page.locator('[data-scene] image[href*="/duck-"]').click();
  await expect(objects(page)).toContainText('hoodie: "teal"');
});
