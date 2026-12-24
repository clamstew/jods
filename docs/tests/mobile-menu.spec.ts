import { expect, test, type Page } from "@playwright/test";
import sidebars from "../sidebars";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

const menu = (page: Page) => page.locator(".navbar-sidebar");
const menuButton = (page: Page) => page.locator(".navbar__toggle");

async function openMenu(page: Page, path: string) {
  // Fonts come from another site, which the tests do not need.
  await page.route(/^https:/, (route) => route.abort());
  await page.goto(path);
  await menu(page).waitFor({ state: "attached" });
  await menuButton(page).tap();
  await expect(menu(page)).toBeVisible();
}

function docIds(items: unknown): string[] {
  return (items as { id?: string; items?: unknown }[]).flatMap((item) =>
    item.items ? docIds(item.items) : [item.id ?? ""]
  );
}

for (const from of ["/", "/blog", "/about", "/guides/web-components"]) {
  test(`two taps to a page in another category, from ${from}`, async ({
    page,
  }) => {
    await openMenu(page, from);
    await menu(page).getByRole("link", { name: "Common Patterns" }).tap();
    await expect(page).toHaveURL(/\/remix\/common-patterns$/);
    await expect(menu(page)).toBeHidden();
  });

  test(`shows every page of sidebars.ts, from ${from}`, async ({ page }) => {
    await openMenu(page, from);
    const links = menu(page).locator(".theme-doc-sidebar-menu a[href]");
    await expect(links).toHaveCount(docIds(sidebars.jodsSidebar).length);
  });
}

test("opens at the current page", async ({ page }) => {
  await openMenu(page, "/remix/common-patterns");
  const current = menu(page).locator('[aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Common Patterns");
  await expect(current).toBeInViewport({ ratio: 1 });
});

test("the page behind stays where it was", async ({ page }) => {
  await page.goto("/remix/common-patterns");
  await page.evaluate(() => window.scrollTo({ top: 600, behavior: "instant" }));
  await menuButton(page).tap();
  await expect(menu(page)).toBeVisible();
  await page.mouse.move(380, 400);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(600);
  await page.locator(".navbar-sidebar__close").tap();
  await expect(menu(page)).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBe(600);
});

test("keeps the focus inside, and Escape gives it back", async ({ page }) => {
  await openMenu(page, "/intro");
  await expect(menu(page)).toBeFocused();
  const inside = () =>
    menu(page).evaluate((el) => el.contains(document.activeElement));
  await page.keyboard.press("Shift+Tab");
  await expect(menu(page).getByRole("link", { name: "Español" })).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await inside()).toBe(true);
  await expect(menu(page).locator("a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
});

test("light and dark: the menu stays open", async ({ page }) => {
  await openMenu(page, "/intro");
  const before = await page.locator("html").getAttribute("data-theme");
  await menu(page).locator(".navbar-sidebar__brand button").first().tap();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", before!);
  await expect(menu(page)).toBeVisible();
});

test("the blog keeps its recent posts", async ({ page }) => {
  await openMenu(page, "/blog");
  await menu(page).getByRole("link", { name: "The jods Journey" }).tap();
  await expect(page).toHaveURL(/\/blog\/jods-journey$/);
});

test("languages: same page, translated labels, links of that language", async ({
  page,
}) => {
  await openMenu(page, "/guides/web-components");
  await menu(page).getByRole("link", { name: "Español" }).tap();
  await expect(page).toHaveURL(/\/es\/guides\/web-components$/);
  await menu(page).waitFor({ state: "attached" });
  await menuButton(page).tap();
  await expect(menu(page)).toContainText("Inicio rápido");
  const hrefs = await menu(page)
    .locator(".theme-doc-sidebar-menu a[href]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs.filter((href) => !href?.startsWith("/es/"))).toEqual([]);
});

for (const path of ["/blog", "/es/blog", "/fr/guides/web-components"]) {
  for (const width of [320, 360, 390]) {
    test(`fits, with 44px targets: ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 640 });
      await openMenu(page, path);
      const problems = await menu(page).evaluate((el) => {
        const drawer = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll("a[href], button"))
          .map((target) => ({
            text: target.textContent || target.getAttribute("aria-label"),
            box: target.getBoundingClientRect(),
          }))
          .filter(
            ({ box }) =>
              box.height < 43.9 ||
              box.width < 43.9 ||
              box.left < drawer.left ||
              box.right > drawer.right
          )
          .map(({ text }) => text);
      });
      expect(problems).toEqual([]);
      const sideways = await page.evaluate(
        () =>
          Array.from(
            document.querySelectorAll("html, .navbar-sidebar, .navbar-sidebar > *")
          ).filter((el) => el.scrollWidth > el.clientWidth).length
      );
      expect(sideways).toBe(0);
    });
  }
}

test("a wide screen has no drawer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/intro");
  await expect(page.locator(".theme-doc-sidebar-container")).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await expect(menuButton(page)).toBeHidden();
});
