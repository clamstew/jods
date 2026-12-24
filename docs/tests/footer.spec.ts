import { expect, test, type Page } from "@playwright/test";

const footer = (page: Page) => page.getByTestId("jods-footer");
const pause = (page: Page) => page.getByRole("button", { name: /^(Pause|Play) animations$/ });

/** The names of what moves right now. */
const moving = (page: Page) =>
  footer(page).evaluate((element) =>
    element.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running").length
  );

for (const path of ["/blog", "/guides/web-components"]) {
  test(`the footer moves only while somebody sees it: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.locator("html[data-has-hydrated=true]").waitFor();
    await expect.poll(() => moving(page)).toBe(0);
    await footer(page).scrollIntoViewIfNeeded();
    await expect.poll(() => moving(page)).toBeGreaterThan(0);
    // On docs pages the button did nothing: Docusaurus wrote over its class.
    await pause(page).click();
    await expect.poll(() => moving(page)).toBe(0);
    await pause(page).click();
    await expect.poll(() => moving(page)).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(() => moving(page)).toBe(0);
  });
}

test("reduced motion: the footer never moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/blog");
  await footer(page).scrollIntoViewIfNeeded();
  await expect(pause(page)).toHaveAccessibleName("Play animations");
  expect(await moving(page)).toBe(0);
});

test("a page at rest asks for no frames and changes nothing", async ({ page }) => {
  await page.addInitScript(() => {
    const work = { frames: 0, changes: 0 };
    Object.assign(window, { work });
    const next = window.requestAnimationFrame;
    window.requestAnimationFrame = (run) => {
      work.frames++;
      return next(run);
    };
    new MutationObserver((changes) => (work.changes += changes.length)).observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
    });
  });
  await page.goto("/blog");
  await footer(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const work = () => page.evaluate(() => ({ ...(window as unknown as { work: object }).work }));
  const before = await work();
  await page.waitForTimeout(1000);
  expect(await work()).toEqual(before);
});
