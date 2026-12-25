const { test, expect } = require("./helpers.js");
const { button, field, says, saysNot, type } = require("./by-name.js");

// What is right for the bikes in tasks/bikes/files/data/bikes.ts
const newest = [
  ["Grey Heron", "Fast Fox", "Little Frog", "Mud Badger", "Old Swan", "Blue Heron"],
  ["Night Owl", "Red Kite", "Rock Goat", "Lunch Break", "Small Otter", "Quick Hare"],
  ["Brown Bear", "Post Pigeon", "Silver Eel", "Tiny Wren", "Green Finch", "Snow Lynx"],
  ["Market Mule", "Long Stork", "Hill Mouse", "First Love"],
];
const city = [
  ["Grey Heron", "Old Swan", "Blue Heron", "Night Owl", "Lunch Break", "Post Pigeon"],
  ["Green Finch", "Market Mule", "First Love"],
];
const road = ["Fast Fox", "Red Kite", "Quick Hare", "Silver Eel", "Long Stork"];

const list = (page) => page.getByRole("list", { name: "Bikes", exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const box = (page, name) => page.getByRole("checkbox", { name, exact: true });
const names = async (page) =>
  (await list(page).getByRole("link").allTextContents()).map((text) => text.trim());
const expectNames = (page, wanted) => expect.poll(() => names(page)).toEqual(wanted);
/** The page shows this bike instead of the list. */
async function expectBike(page, name) {
  await expect(list(page)).toBeHidden();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}
const choose = (page, name, option) => field(page, name).selectOption({ label: option });

/** The fields show these choices, and nothing else is chosen. */
const expectChoices = (page, { type = "All", sizes = [], max = "", order = "Newest" }) =>
  expect
    .poll(async () => {
      const text = (select) => select.selectedOptions[0]?.text.trim();
      const ticked = [];
      for (const size of ["S", "M", "L"]) if (await box(page, size).isChecked()) ticked.push(size);
      return {
        type: await field(page, "Type").evaluate(text),
        sizes: ticked,
        max: await field(page, "Highest price").inputValue(),
        order: await field(page, "Order").evaluate(text),
      };
    })
    .toEqual({ type, sizes, max, order });

test.beforeEach(({ page, site }) => page.goto(site));

test("shows all bikes, 6 on a page [repaint]", async ({ page }) => {
  await expectNames(page, newest[0]);
  await says(page, "Bikes found: 22");
  await says(page, "Page 1 of 4");
  const first = list(page).getByRole("listitem").first();
  await says(first, "City");
  await says(first, "$240");
  await expect(button(page, "Previous")).toBeDisabled();
  for (const at of [1, 2, 3]) {
    await button(page, "Next").click();
    await expectNames(page, newest[at]);
    await says(page, `Page ${at + 1} of 4`);
  }
  await expect(button(page, "Next")).toBeDisabled();
  await button(page, "Previous").click();
  await expectNames(page, newest[2]);
});

test("shows the bikes for type, sizes and price together [repaint]", async ({ page }) => {
  await choose(page, "Type", "City");
  await expectNames(page, city[0]);
  await says(page, "Bikes found: 9");
  await box(page, "S").click();
  await expectNames(page, ["Blue Heron", "Green Finch"]);
  await box(page, "M").click();
  await expectNames(page, [
    "Grey Heron", "Blue Heron", "Night Owl", "Lunch Break", "Green Finch", "First Love",
  ]);
  await field(page, "Highest price").fill("240"); // exactly the price of the first one
  await expectNames(page, ["Grey Heron", "Lunch Break", "Green Finch", "First Love"]);
  await says(page, "Bikes found: 4");
  await box(page, "S").click();
  await expectNames(page, ["Grey Heron", "Lunch Break", "First Love"]);
});

test("shows an empty list when nothing is found", async ({ page }) => {
  await choose(page, "Type", "Road");
  await field(page, "Highest price").fill("50");
  await expectNames(page, []);
  await says(page, "Bikes found: 0");
  await says(page, "Page 1 of 1");
  await expect(button(page, "Previous")).toBeDisabled();
  await expect(button(page, "Next")).toBeDisabled();
});

test("orders the bikes, with the same price as in the data [repaint]", async ({ page }) => {
  await choose(page, "Order", "Cheapest");
  await expectNames(page, [
    "Tiny Wren", "Little Frog", "First Love", "Small Otter", "Old Swan", "Lunch Break",
  ]);
  await choose(page, "Order", "Most expensive");
  await expectNames(page, [
    "Silver Eel", "Rock Goat", "Fast Fox", "Snow Lynx", "Red Kite", "Mud Badger",
  ]);
  await button(page, "Next").click();
  await expectNames(page, [
    "Night Owl", "Quick Hare", "Market Mule", "Long Stork", "Blue Heron", "Brown Bear",
  ]);
  await choose(page, "Order", "Newest");
  await expectNames(page, newest[0]);
});

test("is at page 1 after each choice", async ({ page }) => {
  for (const change of [
    () => choose(page, "Order", "Cheapest"),
    () => field(page, "Highest price").fill("900"),
    () => box(page, "M").click(),
    () => button(page, "Clear").click(),
  ]) {
    await button(page, "Next").click();
    await says(page, "Page 2 of");
    await change();
    await says(page, "Page 1 of");
  }
  await expectNames(page, newest[0]);
});

test("the list follows while the price is typed", async ({ page }) => {
  const price = field(page, "Highest price");
  await price.click();
  await page.keyboard.type("4", { delay: 30 });
  await says(page, "Bikes found: 0");
  await page.keyboard.type("5", { delay: 30 });
  await says(page, "Bikes found: 1");
  await page.keyboard.type("0", { delay: 30 });
  await says(page, "Bikes found: 16");
  await expect(price).toBeFocused();
  await expect(price).toHaveValue("450");
  await price.press("ControlOrMeta+a");
  await price.press("Backspace");
  await says(page, "Bikes found: 22");
});

test("Clear sets all choices back, and is one step [repaint]", async ({ page }) => {
  const chosen = { type: "Road", sizes: ["M", "L"], max: "900", order: "Cheapest" };
  await page.goto(new URL("?type=Road&size=M,L&max=900&sort=cheapest", page.url()).href);
  await expectChoices(page, chosen);
  await button(page, "Clear").click();
  await expectChoices(page, {});
  await expectNames(page, newest[0]);
  await page.goBack();
  await expectChoices(page, chosen);
  await expectNames(page, ["Long Stork", "Red Kite", "Fast Fox"]);
});

test("shows the same after a reload", async ({ page }) => {
  await choose(page, "Type", "City");
  await box(page, "M").click();
  await box(page, "L").click();
  await field(page, "Highest price").fill("500");
  await choose(page, "Order", "Most expensive");
  await button(page, "Next").click();
  await expectNames(page, ["First Love"]);
  await page.reload();
  await expectNames(page, ["First Love"]);
  await says(page, "Page 2 of 2");
  await expectChoices(page, { type: "City", sizes: ["M", "L"], max: "500", order: "Most expensive" });
});

test("the address shows the same to someone else", async ({ page, browser }) => {
  await choose(page, "Type", "City");
  await button(page, "Next").click();
  await expectNames(page, city[1]);
  const other = await (await browser.newContext()).newPage();
  await other.goto(page.url());
  await expectNames(other, city[1]);
  await expectChoices(other, { type: "City" });
  await link(page, "Market Mule").click();
  await expectBike(page, "Market Mule");
  await other.goto(page.url());
  await expectBike(other, "Market Mule");
  await other.context().close();
});

test("writes the choices into the address with the names that are fixed", async ({ page }) => {
  await choose(page, "Type", "City");
  await box(page, "M").click();
  await box(page, "S").click();
  await field(page, "Highest price").fill("800");
  await choose(page, "Order", "Cheapest");
  await expectNames(page, [
    "First Love", "Lunch Break", "Green Finch", "Grey Heron", "Blue Heron", "Night Owl",
  ]);
  const address = () => Object.fromEntries(new URL(page.url()).searchParams);
  await expect
    .poll(() => ({ ...address(), size: address().size?.split(",").sort().join() }))
    .toMatchObject({ type: "City", size: "M,S", max: "800", sort: "cheapest" });
  await link(page, "Lunch Break").click();
  await expect.poll(() => address().bike).toBe("b13");
});

test("Back and Forward go through the choices one by one [repaint]", async ({ page }) => {
  await choose(page, "Type", "City");
  await expectNames(page, city[0]);
  await button(page, "Next").click();
  await expectNames(page, city[1]);
  await box(page, "S").click();
  await expectNames(page, ["Blue Heron", "Green Finch"]);
  await page.goBack();
  await expectNames(page, city[1]);
  await expectChoices(page, { type: "City" });
  await page.goBack();
  await expectNames(page, city[0]);
  await page.goBack();
  await expectNames(page, newest[0]);
  await expectChoices(page, {});
  await page.goForward();
  await page.goForward();
  await page.goForward();
  await expectNames(page, ["Blue Heron", "Green Finch"]);
  await expectChoices(page, { type: "City", sizes: ["S"] });
});

test("typing a price is one step for Back", async ({ page }) => {
  await choose(page, "Type", "City");
  await type(field(page, "Highest price"), "300");
  await says(page, "Bikes found: 6");
  await page.goBack();
  await says(page, "Bikes found: 9");
  await expectChoices(page, { type: "City" });
  await page.goBack();
  await expectChoices(page, {});
  await expectNames(page, newest[0]);
});

test("opens a link from the newsletter, and goes on from there", async ({ page, site }) => {
  await page.goto(`${site}?type=City&size=S,M,L&max=390&sort=expensive&page=2`);
  await expectNames(page, ["Old Swan", "First Love"]);
  await says(page, "Page 2 of 2");
  const chosen = { type: "City", sizes: ["S", "M", "L"], max: "390", order: "Most expensive" };
  await expectChoices(page, chosen);
  await button(page, "Previous").click();
  await expectNames(page, [
    "Market Mule", "Blue Heron", "Post Pigeon", "Grey Heron", "Green Finch", "Lunch Break",
  ]);
  await expectChoices(page, chosen);
});

test("opens links with mistakes", async ({ page, site }) => {
  await page.goto(`${site}?type=Boat&size=X&max=cheap&sort=best&page=zero&color=red`);
  await expectNames(page, newest[0]);
  await expectChoices(page, {});
  await page.goto(`${site}?type=City&page=9`);
  await expectNames(page, city[1]);
  await says(page, "Page 2 of 2");
  await expect(button(page, "Next")).toBeDisabled();
  await button(page, "Previous").click();
  await expectNames(page, city[0]);
});

test("shows one bike, and Back leads to the list as it was [repaint]", async ({ page }) => {
  await choose(page, "Type", "City");
  await button(page, "Next").click();
  await link(page, "Green Finch").click();
  await expectBike(page, "Green Finch");
  await says(page, "Five gears and a bell that everyone hears.");
  await says(page, "$210");
  await expect(field(page, "Type")).toBeHidden();
  await page.reload();
  await expectBike(page, "Green Finch");
  await page.goBack();
  await expectNames(page, city[1]);
  await expectChoices(page, { type: "City" });
  await expect(link(page, "Back to the list")).toBeHidden();
});

test("the link back leads to the same choices and page", async ({ page }) => {
  await choose(page, "Type", "City");
  await button(page, "Next").click();
  await link(page, "Market Mule").click();
  await expectBike(page, "Market Mule");
  await link(page, "Back to the list").click();
  await expectNames(page, city[1]);
  await expectChoices(page, { type: "City" });
});

test("a link can lead to a bike, also to one that is gone", async ({ page, site }) => {
  for (const [id, text] of [["b15", "New chain and new pedals."], ["b99", "This bike is gone"]]) {
    await page.goto(`${site}?type=Road&bike=${id}`);
    await says(page, text);
    await expect(list(page)).toBeHidden();
    await link(page, "Back to the list").click();
    await expectNames(page, road);
    await saysNot(page, text);
  }
});

test("a bike can be opened in a new tab", async ({ page, context }) => {
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    link(page, "Old Swan").click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expectBike(tab, "Old Swan");
  await expectNames(page, newest[0]);
});

test("the title of the tab belongs to what is shown [repaint]", async ({ page }) => {
  await expect(page).toHaveTitle("Bikes");
  await link(page, "Fast Fox").click();
  await expect(page).toHaveTitle("Fast Fox");
  await page.goBack();
  await expect(page).toHaveTitle("Bikes");
  await page.goForward();
  await expect(page).toHaveTitle("Fast Fox");
  await link(page, "Back to the list").click();
  await expect(page).toHaveTitle("Bikes");
});
