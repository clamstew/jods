import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const line = (page: Page) => page.getByTestId("duck-line");
const objects = (page: Page) => page.getByTestId("duck-objects");
const stage = (page: Page) => page.locator("[data-scene]");

/** `webgl` false: no 3D at all. True: 3D, also on a machine without a graphics card. */
async function openHome(page: Page, webgl = false) {
  // Fonts come from another site, which the tests do not need.
  await page.route(/^https:/, (route) => route.abort());
  await page.addInitScript((on) => {
    const original = HTMLCanvasElement.prototype.getContext as (type: string, options?: object) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      if (!on && type.startsWith("webgl")) return null;
      return original.call(this, type, options && { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof HTMLCanvasElement.prototype.getContext;
  }, webgl);
  await page.goto("/");
  // The buttons are in the HTML, but a click counts only from here on.
  await page.locator("html[data-has-hydrated=true]").waitFor();
}

test("every quick click runs, in order", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3"); // the duck's own first line
  await button(page, "New hoodie").click();
  await button(page, "New hoodie").click();
  await button(page, "Hood off").click();
  await button(page, "Feed Pip").click();
  await expect(objects(page)).toContainText('mood: "happy", acorns: 4');
  await expect(objects(page)).toContainText('hood: false, hoodie: "violet"');
});

test("too many acorns: the line that empties the cheeks is on screen too", async ({ page }) => {
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3");
  for (let i = 0; i < 3; i++) await button(page, "Feed Pip").click();
  await expect(objects(page)).toContainText("acorns: 6");
  await expect(line(page)).toContainText("pip.acorns = 0;");
  await expect(objects(page)).toContainText("acorns: 0");
  await expect(page.getByText('const pip = store({ mood: "happy", acorns: 2 });')).toBeVisible();
});

test("without WebGL the picture follows, and no 3D code loads", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => scripts.push(request.url()));
  await openHome(page);
  const picture = stage(page).getByRole("img");
  await expect(objects(page)).toContainText("acorns: 3");
  const before = await picture.innerHTML();
  await button(page, "Nap time").click();
  await expect(button(page, "Wake up")).toBeVisible();
  expect(await picture.innerHTML()).not.toBe(before);
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
  expect(scripts.filter((url) => url.includes("duck-scene"))).toEqual([]);
});

test("the 3D scene takes the place of the picture, and goes away with the page", async ({ page }) => {
  await openHome(page, true);
  const box = await stage(page).boundingBox();
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
  expect(await stage(page).boundingBox()).toEqual(box);
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL(/\/blog$/);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-scene", "3d", { timeout: 20000 });
  await expect(page.locator("canvas")).toHaveCount(1);
});

test("reduced motion keeps the picture and runs a line at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page, true);
  await button(page, "Hood off").click();
  await expect(line(page)).toContainText("duck.hood = false;", { timeout: 300 });
  await expect(stage(page)).toHaveAttribute("data-scene", "flat");
});

test("the duck of the picture never leaves its place, also not on arrival", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript(() => {
    const places = ((window as unknown as { places: number[] }).places = []) as number[];
    const look = () => {
      const duck = [...document.querySelectorAll("[data-scene] svg image")].at(-1);
      if (duck) places.push(Math.round(duck.getBoundingClientRect().left));
      requestAnimationFrame(look);
    };
    look();
  });
  await openHome(page);
  await expect(objects(page)).toContainText("acorns: 3");
  await button(page, "New hoodie").click();
  await expect(objects(page)).toContainText("teal");
  await page.waitForTimeout(600);
  const places = await page.evaluate(() => (window as unknown as { places: number[] }).places);
  expect(places.length).toBeGreaterThan(20);
  // The hop makes it a little wider, but does not move it.
  expect(Math.max(...places) - Math.min(...places)).toBeLessThan(6);
});
