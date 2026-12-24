import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const section = (page: Page) => page.getByTestId("jods-live-section");
const list = (page: Page) => section(page).locator("todo-list");
const lines = (page: Page) => list(page).locator("samp");
const press = (page: Page, name: string) => list(page).getByRole("button", { name, exact: true }).click();

const START = ['{ text: "Hide acorns", done: true }', '{ text: "Remember where", done: false }', "left: 1"];

async function openHome(page: Page) {
  // Fonts come from another site, which the tests do not need.
  await page.route(/^https:/, (route) => route.abort());
  await page.goto("/");
  await expect(lines(page)).toHaveText(START);
}

test("the code on the page is the code that runs", async ({ page }) => {
  await openHome(page);
  const file = readFileSync(resolve(__dirname, "../src/components/LiveList/list.js"), "utf8");
  const shown = await section(page).locator("pre .token-line").allInnerTexts();
  expect(shown.map((line) => line.trimEnd()).join("\n").trim()).toBe(file.trim());
});

test("tick, add and remove change the store, and undo brings each back", async ({ page }) => {
  await openHome(page);
  await expect(list(page).getByRole("button", { name: "Undo" })).toHaveAttribute("aria-disabled", "true");

  await list(page).getByRole("checkbox", { name: "Remember where" }).check();
  const ticked = [START[0], '{ text: "Remember where", done: true }', "left: 0"];
  await expect(lines(page)).toHaveText(ticked);

  await list(page).getByRole("textbox", { name: "New to-do" }).fill('Ask "the" duck');
  await page.keyboard.press("Enter");
  const added = [ticked[0], ticked[1], '{ text: "Ask \\"the\\" duck", done: false }', "left: 1"];
  await expect(lines(page)).toHaveText(added);
  await expect(list(page).getByRole("textbox")).toHaveValue("");
  await expect(list(page).getByRole("textbox")).toBeFocused();

  await press(page, "Remove: Hide acorns");
  await expect(lines(page)).toHaveText(added.slice(1));
  await expect(list(page).getByRole("button", { name: "Undo" })).toBeFocused();

  for (const before of [added, ticked, START]) {
    await page.keyboard.press("Enter");
    await expect(lines(page)).toHaveText(before);
  }
  await expect(list(page).getByRole("checkbox", { name: "Remember where" })).not.toBeChecked();
  // At the start, Undo does nothing and keeps the focus.
  await page.keyboard.press("Enter");
  await expect(lines(page)).toHaveText(START);
  await expect(list(page).getByRole("button", { name: "Undo" })).toBeFocused();

  await press(page, "Redo");
  await expect(lines(page)).toHaveText(ticked);
});

test("the list and its redo are still there after a visit to another page", async ({ page }) => {
  await openHome(page);
  await list(page).getByRole("checkbox", { name: "Remember where" }).check();
  await press(page, "Undo");
  await page.getByRole("link", { name: "Try it in your project" }).click();
  await expect(section(page)).toHaveCount(0);
  await page.goBack();
  await expect(lines(page)).toHaveText(START);
  await press(page, "Redo");
  await expect(lines(page)).toHaveText([START[0], '{ text: "Remember where", done: true }', "left: 0"]);
});

test("only the lines that changed light up", async ({ page }) => {
  await openHome(page);
  const lit = () =>
    lines(page).evaluateAll((all) =>
      all.filter((line) => line.querySelector("span")!.getAnimations().length > 0).map((line) => line.textContent),
    );
  expect(await lit()).toEqual([]);
  await press(page, "Remove: Hide acorns");
  await expect(lines(page)).toHaveCount(2);
  expect(await lit()).toEqual([]);
  await list(page).getByRole("checkbox").check();
  expect(await lit()).toEqual(['{ text: "Remember where", done: true }', "left: 0"]);
});

test("the same text twice is two rows, and an empty one is none", async ({ page }) => {
  await openHome(page);
  const input = list(page).getByRole("textbox");
  for (const text of ["Hide acorns", "   "]) {
    await input.fill(text);
    await page.keyboard.press("Enter");
  }
  await expect(lines(page)).toHaveText([START[0], START[1], '{ text: "Hide acorns", done: false }', "left: 2"]);
  await list(page).getByRole("checkbox", { name: "Hide acorns" }).nth(1).check();
  await expect(lines(page).nth(2)).toHaveText(START[0]);
  await expect(lines(page).last()).toHaveText("left: 1");
});

test("no light for people who want less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  await list(page).getByRole("checkbox", { name: "Remember where" }).check();
  const names = await lines(page).locator("span").evaluateAll((all) => all.map((one) => getComputedStyle(one).animationName));
  expect(new Set(names)).toEqual(new Set(["none"]));
});

for (const width of [320, 390, 1280]) {
  test(`nothing in the list is cut off at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openHome(page);
    await list(page).getByRole("textbox").fill("m".repeat(40));
    await page.keyboard.press("Enter");
    await expect(lines(page)).toHaveCount(4);
    expect(await page.getByTestId("live-list").evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  });
}

test("arriving moves nothing", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  // Keep the element's own files back until the still list is measured.
  await page.route(/^https:/, (route) => route.abort());
  await page.route(/assets\/js\//, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes('define("todo-list")')) await held;
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  const height = () => page.getByTestId("live-list").evaluate((box) => box.getBoundingClientRect().height);
  await expect(section(page).locator("[data-still]")).toBeVisible();
  const still = await height();
  release();
  await expect(list(page)).toBeVisible();
  expect(await height()).toBe(still);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the list, the store and the code are there", async ({ page }) => {
    await page.goto("/");
    await expect(section(page).locator("[data-still] samp")).toHaveText(START);
    await expect(section(page).locator("pre")).toContainText("history(list)");
    await expect(section(page).getByRole("link", { name: "Try it in your project" })).toBeVisible();
  });
});
