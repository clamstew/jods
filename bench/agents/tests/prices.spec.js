const { test, expect, button, choice, field, keys, leave, says, saysNot, settle, type } = require("./person.js");

// What is right for the parts in tasks/prices/files/data/parts.ts
const list = (page) => page.getByRole("list", { name: "Parts", exact: true });
const items = (page) => list(page).getByRole("listitem");
/** A list may have only those items in the page that are on the screen. */
const row = (page, name) =>
  items(page).filter({ hasText: new RegExp(`${name.replace(/[,. ]+/g, "[,.\\s]+")}(?!\\d)`) });
const price = (page, name) => field(row(page, name), "Price");
const search = (page) => field(page, "Search");
const onlyChanged = (page) => choice(page, "checkbox", "Only changed");

/** The list has so many parts, and begins with these. */
async function expectParts(page, found, ...first) {
  await says(page, `Found: ${found}`);
  for (const [i, name] of first.entries()) await expect(items(page).nth(i)).toContainText(name);
}

/** Turns the wheel over the list until this part is on the screen. */
async function scrollTo(page, name, step) {
  await items(page).first().hover();
  for (let i = 0; i < 150; i++) {
    const there = await expect(row(page, name)).toBeInViewport({ timeout: 50 }).then(() => true, () => false);
    if (there) return;
    await page.mouse.wheel(0, step);
  }
  throw new Error(`${name} did not come onto the screen`);
}

async function setPrice(page, name, text) {
  await price(page, name).click();
  await price(page, name).fill(text);
  await price(page, name).press("Enter");
}

test.beforeEach(({ page, site }) => page.goto(site));

test("shows all parts, down to the last one [repaint]", async ({ page }) => {
  test.setTimeout(60_000);
  await expectParts(page, 4800, "Wood screw, steel, 3 mm, pack of 1", "Wood screw, steel, 3 mm, pack of 5");
  await says(page, "Changed: 0");
  await says(items(page).first(), "Screws");
  await expect(price(page, "Wood screw, steel, 3 mm, pack of 5")).toHaveValue("2.00");
  await scrollTo(page, "Box hinge, white, 25 mm, pack of 500", 20_000);
  await says(row(page, "Box hinge, white, 25 mm, pack of 500"), "Hinges");
  await expect(price(page, "Box hinge, white, 25 mm, pack of 500")).toHaveValue("12.35");
});

test("finds parts with all words of the search [repaint]", async ({ page }) => {
  await search(page).fill("brass wood");
  await expectParts(page, 100, "Wood screw, brass, 3 mm, pack of 1", "Wood screw, brass, 3 mm, pack of 5");
  await search(page).fill("COPPER box 12 200");
  await expectParts(page, 1, "Box hinge, copper, 12 mm, pack of 200");
  await expect(items(page)).toHaveCount(1);
  await search(page).fill("zebra");
  await says(page, "Found: 0");
  await expect(items(page)).toHaveCount(0);
  await search(page).fill("  ");
  await expectParts(page, 4800, "Wood screw, steel, 3 mm, pack of 1");
});

test("combines the search with a group [repaint]", async ({ page }) => {
  await field(page, "Group").selectOption({ label: "Nuts" });
  await expectParts(page, 1200, "Hex nut, steel, 3 mm, pack of 1");
  await search(page).fill("nylon 16");
  await expectParts(page, 20, "Hex nut, nylon, 16 mm, pack of 1");
  await field(page, "Group").selectOption({ label: "Hinges" });
  await expectParts(page, 20, "Door hinge, nylon, 16 mm, pack of 1");
  await field(page, "Group").selectOption({ label: "All" });
  await says(page, "Found: 80");
});

test("follows while the owner types, who does not have to wait", async ({ page }) => {
  await search(page).click();
  const start = Date.now();
  await keys(page, "ceil");
  await says(page, "Found: 600");
  await keys(page, "ing black 20");
  await says(page, "Found: 28");
  expect(Date.now() - start, "time for 16 keys").toBeLessThan(12_000);
  await expect(search(page)).toBeFocused();
  await expect(search(page)).toHaveValue("ceiling black 20");
  await expectParts(page, 28, "Ceiling hook, black, 3 mm, pack of 20");
});

test("starts at the top again after another search", async ({ page }) => {
  await scrollTo(page, "Wood screw, steel, 12 mm, pack of 1", 400);
  await search(page).fill("screw");
  await says(page, "Found: 1200");
  await expect(row(page, "Wood screw, steel, 3 mm, pack of 1")).toBeInViewport();
  await scrollTo(page, "Wood screw, steel, 12 mm, pack of 1", 400);
  await field(page, "Group").selectOption({ label: "Nuts" });
  await search(page).fill("");
  await expect(row(page, "Hex nut, steel, 3 mm, pack of 1")).toBeInViewport();
});

test("changes a price with Enter, not while typing [repaint]", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await type(price(page, name), "2.7");
  await settle(page);
  await says(page, "Changed: 0");
  await saysNot(row(page, name), "was");
  await keys(page, "5");
  await page.keyboard.press("Enter");
  await says(page, "Changed: 1");
  await says(row(page, name), "was $2.00");
  await expect(price(page, name)).toHaveValue("2.75");
  await expect(items(page).filter({ hasText: "was" })).toHaveCount(1);
});

test("changes a price when the field is left [repaint]", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 10";
  await type(price(page, name), "4.10");
  await leave(page);
  await says(row(page, name), "was $3.00");
  await says(page, "Changed: 1");
  await type(price(page, name), "3.00");
  await leave(page);
  await saysNot(row(page, name), "was");
  await says(page, "Changed: 0");
  await expect(button(row(page, name), "Reset")).toBeHidden();
});

test("a price that is not a number above 0 is not taken", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  for (const [i, wrong] of ["cheap", "", "0", "-1"].entries()) {
    await price(page, name).fill(wrong);
    if (i % 2) await price(page, name).press("Enter");
    else await leave(page);
    await expect(price(page, name)).toHaveValue("2.00");
  }
  await says(page, "Changed: 0");
  await setPrice(page, name, "2.50");
  await price(page, name).fill("x");
  await leave(page);
  await expect(price(page, name)).toHaveValue("2.50");
  await says(row(page, name), "was $2.00");
});

test("resets one price [repaint]", async ({ page }) => {
  const [one, two] = ["Wood screw, steel, 3 mm, pack of 1", "Wood screw, steel, 3 mm, pack of 10"];
  await setPrice(page, one, "1.50");
  await setPrice(page, two, "3.50");
  await says(page, "Changed: 2");
  await button(row(page, one), "Reset").click();
  await expect(price(page, one)).toHaveValue("1.00");
  await saysNot(row(page, one), "was");
  await expect(price(page, two)).toHaveValue("3.50");
  await says(page, "Changed: 1");
});

test("changes all prices that are found, by percent [repaint]", async ({ page }) => {
  await search(page).fill("hex nylon 16");
  await expectParts(page, 10, "Hex nut, nylon, 16 mm, pack of 1");
  await field(page, "Percent").fill("20");
  await button(page, "Change prices").click();
  await says(page, "Changed: 10");
  await expect(price(page, "Hex nut, nylon, 16 mm, pack of 1")).toHaveValue("2.46");
  await expect(price(page, "Hex nut, nylon, 16 mm, pack of 5")).toHaveValue("3.66");
  await says(row(page, "Hex nut, nylon, 16 mm, pack of 5"), "was $3.05");
  await search(page).fill("hex nylon");
  await expect(price(page, "Hex nut, nylon, 3 mm, pack of 1")).toHaveValue("1.70");
  await says(page, "Changed: 10");
});

test("starts from the price of now, and rounds to the cent", async ({ page }) => {
  const name = "Hex nut, nylon, 16 mm, pack of 1";
  await search(page).fill("hex nylon 16");
  await setPrice(page, name, "2.00");
  await field(page, "Percent").fill("3.4");
  await button(page, "Change prices").click();
  await expect(price(page, name)).toHaveValue("2.07");
  await button(page, "Change prices").click(); // 2.14038
  await expect(price(page, name)).toHaveValue("2.14");
  await says(row(page, name), "was $2.05");
  await field(page, "Percent").fill("-50");
  await button(page, "Change prices").click();
  await expect(price(page, name)).toHaveValue("1.07");
  await field(page, "Percent").fill("");
  const empty = button(page, "Change prices");
  if (await empty.isEnabled()) await empty.click();
  await settle(page);
  await expect(price(page, name)).toHaveValue("1.07");
});

test("changes and resets all 4800 prices [repaint]", async ({ page }) => {
  const [first, last] = ["Wood screw, steel, 3 mm, pack of 1", "Box hinge, white, 25 mm, pack of 500"];
  await field(page, "Percent").fill("100");
  await button(page, "Change prices").click();
  await says(page, "Changed: 4800");
  await expect(price(page, first)).toHaveValue("2.00");
  await search(page).fill("box white 25 mm 500");
  await expect(price(page, last)).toHaveValue("24.70");
  await button(page, "Reset all").click();
  await says(page, "Changed: 0");
  await expect(price(page, last)).toHaveValue("12.35");
  await search(page).fill("");
  await expect(price(page, first)).toHaveValue("1.00");
  await expect(items(page).filter({ hasText: "was" })).toHaveCount(0);
});

test("shows only what is changed, together with a search [repaint]", async ({ page }) => {
  await search(page).fill("copper box 12 200");
  await setPrice(page, "Box hinge, copper, 12 mm, pack of 200", "11");
  await search(page).fill("");
  await setPrice(page, "Wood screw, steel, 3 mm, pack of 5", "2.50");
  await onlyChanged(page).click();
  await expectParts(page, 2, "Wood screw, steel, 3 mm, pack of 5", "Box hinge, copper, 12 mm, pack of 200");
  await expect(items(page)).toHaveCount(2);
  await search(page).fill("hinge");
  await expectParts(page, 1, "Box hinge, copper, 12 mm, pack of 200");
  await button(items(page).first(), "Reset").click();
  await says(page, "Found: 0");
  await says(page, "Changed: 1");
  await expect(items(page)).toHaveCount(0);
  await search(page).fill("");
  await expectParts(page, 1, "Wood screw, steel, 3 mm, pack of 5");
  await onlyChanged(page).click();
  await says(page, "Found: 4800");
});

test("keeps a changed price whatever is searched next", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await setPrice(page, name, "2.50");
  await search(page).fill("nylon");
  await expectParts(page, 800, "Wood screw, nylon, 3 mm, pack of 1");
  await expect(items(page).filter({ hasText: "was" })).toHaveCount(0);
  await search(page).fill("steel");
  await expect(price(page, name)).toHaveValue("2.50");
  await says(row(page, name), "was $2.00");
  await expect(price(page, "Wood screw, steel, 3 mm, pack of 1")).toHaveValue("1.00");
});

test("Reset all also resets what is not found now", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await setPrice(page, name, "2.50");
  await search(page).fill("brass");
  await setPrice(page, "Wood screw, brass, 3 mm, pack of 1", "9.00");
  await says(page, "Changed: 2");
  await button(page, "Reset all").click();
  await says(page, "Changed: 0");
  await expect(price(page, "Wood screw, brass, 3 mm, pack of 1")).toHaveValue("1.10");
  await search(page).fill("");
  await expect(price(page, name)).toHaveValue("2.00");
});

test("the list stays where it is when a price changes", async ({ page }) => {
  const name = "Wood screw, steel, 12 mm, pack of 1";
  await scrollTo(page, name, 400);
  await price(page, name).click();
  const top = async () => (await row(page, name).boundingBox())?.y;
  const before = await top();
  await price(page, name).fill("9.00");
  await price(page, name).press("Enter");
  await says(row(page, name), "was $1.30");
  expect(Math.abs((await top()) - before)).toBeLessThan(20);
  await button(row(page, name), "Reset").click();
  await saysNot(row(page, name), "was");
  await expect(row(page, name)).toBeInViewport();
});
