import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const components = (page: Page) => page.getByTestId("jods-element-section");
const frameworks = (page: Page) => page.getByTestId("jods-framework-section");

async function openHome(page: Page) {
  // No 3D: these tests are about the sections below it.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await page.locator("html[data-has-hydrated=true]").waitFor();
}

test("agents come right after the header, then components, frameworks and cards", async ({ page }) => {
  await openHome(page);
  const order = await page.locator("section").evaluateAll((all) => all.map((one) => one.id));
  expect(order.slice(1, 7)).toEqual(["agents", "web-components", "framework-showcase", "features", "try-jods-live", "compare"]);
  // Screen readers and reader views look for the main part of the page.
  await expect(page.locator("main > section")).toHaveCount(order.length);
  await expect(components(page).getByRole("tab")).toHaveCount(0);
  await expect(components(page).locator("pre")).toHaveCount(1);
});

test("the code on the page is the code that runs", async ({ page }) => {
  await openHome(page);
  const file = readFileSync(resolve(__dirname, "../src/components/JodsElement/my-counter.js"), "utf8");
  const shown = await components(page).locator("pre .token-line").allInnerTexts();
  expect(shown.map((line) => line.trimEnd()).join("\n").trim()).toBe(file.trim());
});

test("two counters read one store, and a button keeps the focus", async ({ page }) => {
  await openHome(page);
  const counters = page.locator("my-counter");
  const shown = await page.getByTestId("two-counters").innerText();
  expect(shown.match(/<my-counter>/g)).toHaveLength(await counters.count());
  await counters.first().getByRole("button").click();
  await page.keyboard.press("Enter");
  await expect(counters.locator("b")).toHaveText(["2", "2"]);
  await expect(counters.first().getByRole("button")).toBeFocused();
});

test("each framework is one click away, or an arrow key", async ({ page }) => {
  await openHome(page);
  const panel = frameworks(page).getByRole("tabpanel");
  for (const [name, entry] of [
    ["Preact", "jods/preact"],
    ["React", "jods/react"],
  ]) {
    await frameworks(page).getByRole("tab", { name, exact: true }).click();
    await expect(panel).toContainText(`"${entry}"`);
    await expect(panel.getByRole("link", { name: `${name} guide` })).toBeVisible();
  }
  await page.keyboard.press("ArrowLeft");
  const last = frameworks(page).getByRole("tab", { name: "Preact", exact: true });
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-selected", "true");
});

for (const width of [320, 390, 768, 1280]) {
  test(`nothing is wider than the page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openHome(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // The body hides what is too wide, so look at the parts themselves.
    const right = await page
      .locator("#agents .container > *, #web-components .container > *, #framework-showcase .container > *, #features .container > *, #try-jods-live .container > *")
      .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
    expect(right).toBeLessThanOrEqual(width);
  });
}

for (const [path, text] of [
  ["/", "Built for agents"],
  ["/es", "Hecho para agentes"],
  ["/fr", "Conçu pour les agents"],
]) {
  test("the agents badge of " + path + " leads to the agents section", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto(path);
    await page.locator("html[data-has-hydrated=true]").waitFor();
    const badge = page.getByTestId("jods-hero-section").getByRole("link", { name: text });
    await expect(badge).toHaveAttribute("href", "#agents");
    await badge.click();
    await expect(page).toHaveURL(/#agents$/);
    const section = page.getByTestId("jods-agents-section");
    await expect(section.getByRole("heading", { level: 2 })).toBeInViewport();
    await expect(section.locator("h3")).toHaveCount(4);
    await expect(section.locator("pre")).toContainText('import { store } from "jods";');
    const prefix = path === "/" ? "" : path;
    await expect(section.locator('a[href="' + prefix + '/faq#agents"]')).toBeVisible();
  });
}
