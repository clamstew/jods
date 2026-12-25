const { test, expect, button, choice, choose, field, put, says, saysNot, settle } = require("./person.js");

const nothing = "There is nothing here";
const old = {
  Mia: [["Pocket money", "5.00"], ["Ice cream", "-2.50"], ["Grandma", "20.00"]],
  Ben: [],
  "Zoë & Co": [["Comic", "-0.75"]],
};

const link = (where, name) => where.getByRole("link", { name, exact: true });
const heading = (page, name) => page.getByRole("heading", { name, exact: true });
/** The items of a list, but not one that only says that there is nothing yet. */
const items = (page, list, part) =>
  page.getByRole("list", { name: list, exact: true }).getByRole("listitem").filter({ has: page.getByRole(part) });
const children = (page) => items(page, "Children", "link");
const entries = (page) => items(page, "Entries", "button");
const entry = (page, at) => entries(page).nth(at);
const toAll = (page) => link(page, "All children").click();

const names = async (page) =>
  (await children(page).getByRole("link").allTextContents()).map((text) => text.trim());
const expectChildren = (page, wanted) => expect.poll(() => names(page)).toEqual(wanted);
/** The entries show these texts and amounts, from the top: ["Ice cream -$2.50"]. */
async function expectEntries(page, ...wanted) {
  await expect(entries(page)).toHaveCount(wanted.length);
  for (const [i, text] of wanted.entries()) {
    const [, what, amount] = /^(.*) (\S+)$/.exec(text);
    await says(entry(page, i), what);
    await says(entry(page, i), amount);
  }
}

async function addChild(page, name) {
  await field(page, "New child").fill(name);
  await button(page, "Add").click();
  await expect(link(page, name)).toBeVisible();
}
/** The page shows this child, and not the list where its name may be a heading too. */
async function expectChild(page, name) {
  await says(page, "Balance:");
  await expect(heading(page, name)).toBeVisible();
}
async function open(page, name) {
  await link(page, name).click();
  await expectChild(page, name);
}
/** From the view of a child to the form and back. */
async function addEntry(page, what, amount) {
  await link(page, "New entry").click();
  if (amount < 0) await choose(choice(page, "radio", "Spends"));
  await field(page, "What for").fill(what);
  await field(page, "Amount").fill(String(Math.abs(amount)));
  await button(page, "Save").click();
  await expect(link(page, "New entry")).toBeVisible();
}

/** What the old page has saved, before the new page is opened for the first time. */
async function openWithOld(page, site, saved = JSON.stringify(old)) {
  await page.goto(`${site}not-there`);
  await page.evaluate((text) => localStorage.setItem("pocket-money", text), saved);
  await page.goto(site);
}

test.describe.configure({ timeout: 45_000 }); // a person needs longer than a script

test("adds children, each name once [repaint]", async ({ page, site }) => {
  await page.goto(site);
  await says(page, "All together: $0.00");
  await addChild(page, "Mia");
  await expect(field(page, "New child")).toHaveValue("");
  await field(page, "New child").fill("Ben");
  await field(page, "New child").press("Enter");
  await expectChildren(page, ["Mia", "Ben"]);
  await says(children(page).nth(1), "$0.00");
  for (const wrong of ["  ", "Mia"]) {
    await field(page, "New child").fill(wrong);
    await field(page, "New child").press("Enter");
    await settle(page);
  }
  await addChild(page, "Zoe");
  await expectChildren(page, ["Mia", "Ben", "Zoe"]);
});

test("adds entries, the newest at the top [repaint]", async ({ page, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await open(page, "Mia");
  await says(page, "Balance: $0.00");
  await addEntry(page, "Pocket money", 5);
  await expectEntries(page, "Pocket money +$5.00");
  await addEntry(page, "Ice cream", -2.5);
  await expectEntries(page, "Ice cream -$2.50", "Pocket money +$5.00");
  await says(page, "Balance: $2.50");
  await addEntry(page, "Comic", -4);
  await says(page, "Balance: -$1.50");
});

test("knows how much all have, after each change [repaint]", async ({ page, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await addChild(page, "Ben");
  await open(page, "Mia");
  await addEntry(page, "Coin", 0.1);
  await addEntry(page, "Coin", 0.2);
  await toAll(page);
  await says(children(page).nth(0), "$0.30");
  await says(children(page).nth(1), "$0.00");
  await says(page, "All together: $0.30");
  await open(page, "Ben");
  await expectEntries(page);
  await addEntry(page, "Comic", -2);
  await toAll(page);
  await says(children(page).nth(1), "-$2.00");
  await says(page, "All together: -$1.70");
});

test("the form saves nothing that is not complete", async ({ page, site }) => {
  const message = "Please fill in both fields";
  await page.goto(site);
  await addChild(page, "Mia");
  await open(page, "Mia");
  await link(page, "New entry").click();
  await expect(choice(page, "radio", "Gets")).toBeChecked();
  await saysNot(page, message);
  for (const [what, amount] of [["  ", "5"], ["Comic", ""], ["Comic", "0"], ["Comic", "-1"], ["Comic", "two"]]) {
    await field(page, "What for").fill(what);
    await put(field(page, "Amount"), amount);
    await button(page, "Save").click();
    await says(page, message);
  }
  await expect(field(page, "What for")).toHaveValue("Comic");
  await field(page, "Amount").fill("2");
  await button(page, "Save").click();
  await expectEntries(page, "Comic +$2.00");
});

test("Cancel keeps nothing, and the next form is empty [repaint]", async ({ page, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await open(page, "Mia");
  await link(page, "New entry").click();
  await choose(choice(page, "radio", "Spends"));
  await field(page, "What for").fill("Comic");
  await field(page, "Amount").fill("3");
  await button(page, "Cancel").click();
  await expectChild(page, "Mia");
  await expectEntries(page);
  await link(page, "New entry").click();
  await expect(field(page, "What for")).toHaveValue("");
  await expect(field(page, "Amount")).toHaveValue("");
  await expect(choice(page, "radio", "Gets")).toBeChecked();
});

test("changes an entry, which stays at its place [repaint]", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Mia");
  await link(entry(page, 1), "Change").click();
  await expect(field(page, "What for")).toHaveValue("Ice cream");
  await expect(choice(page, "radio", "Spends")).toBeChecked();
  expect(Number(await field(page, "Amount").inputValue())).toBe(2.5);
  await field(page, "What for").fill("Ice tea");
  await field(page, "Amount").fill("3");
  await button(page, "Save").click();
  await expectEntries(page, "Grandma +$20.00", "Ice tea -$3.00", "Pocket money +$5.00");
  await says(page, "Balance: $22.00");
  await link(entry(page, 2), "Change").click();
  await expect(field(page, "What for")).toHaveValue("Pocket money");
  await expect(choice(page, "radio", "Gets")).toBeChecked();
  await choose(choice(page, "radio", "Spends"));
  await button(page, "Save").click();
  await says(page, "Balance: $12.00");
});

test("removes the right one of two equal entries [repaint]", async ({ page, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await open(page, "Mia");
  await addEntry(page, "Coin", 1);
  await addEntry(page, "Comic", -3);
  await addEntry(page, "Coin", 1);
  await button(entry(page, 0), "Remove").click();
  await expectEntries(page, "Comic -$3.00", "Coin +$1.00");
  await says(page, "Balance: -$2.00");
  await toAll(page);
  await says(page, "All together: -$2.00");
});

test("each view has its address", async ({ page, site }) => {
  await openWithOld(page, site);
  const address = (pattern) => expect.poll(() => new URL(page.url()).hash).toMatch(pattern);
  await open(page, "Mia");
  await address(/^#\/child\/[^/]+$/);
  await link(page, "New entry").click();
  await address(/^#\/child\/[^/]+\/new$/);
  await button(page, "Cancel").click();
  await address(/^#\/child\/[^/]+$/);
  await link(entry(page, 0), "Change").click();
  await address(/^#\/child\/[^/]+\/entry\/[^/]+$/);
  await toAll(page);
  await address(/^(#\/)?$/);
  await expectChildren(page, ["Mia", "Ben", "Zoë & Co"]);
});

test("Back and Forward go through the views [repaint]", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Mia");
  await toAll(page);
  await open(page, "Ben");
  await page.goBack();
  await expectChildren(page, ["Mia", "Ben", "Zoë & Co"]);
  await saysNot(page, "Balance:");
  await page.goBack();
  await expectChild(page, "Mia");
  await expect(entries(page)).toHaveCount(3);
  await page.goForward();
  await page.goForward();
  await expectChild(page, "Ben");
  await expect(entries(page)).toHaveCount(0);
});

test("Back does not lead to a form that is done", async ({ page, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await open(page, "Mia");
  await addEntry(page, "Comic", -3);
  await page.goBack();
  await settle(page);
  await expect(button(page, "Save")).toBeHidden();
  await page.goto(site);
  await open(page, "Mia");
  await link(entry(page, 0), "Change").click();
  await button(page, "Cancel").click();
  await expectChild(page, "Mia");
  await page.goBack();
  await settle(page);
  await expect(button(page, "Save")).toBeHidden();
});

test("shows the same after a reload and in another tab", async ({ page, context, site }) => {
  await page.goto(site);
  await addChild(page, "Mia");
  await addChild(page, "Ben");
  await open(page, "Ben");
  await addEntry(page, "Ball", -8);
  await page.reload();
  await expectChild(page, "Ben");
  await expectEntries(page, "Ball -$8.00");
  await link(entry(page, 0), "Change").click();
  await expect(field(page, "What for")).toHaveValue("Ball");
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(field(other, "What for")).toHaveValue("Ball");
  await page.reload();
  await expect(field(page, "What for")).toHaveValue("Ball");
});

test("an address leads from one child to another [repaint]", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Ben");
  await link(page, "New entry").click();
  const form = page.url();
  await button(page, "Cancel").click();
  await toAll(page);
  await open(page, "Mia");
  await link(page, "New entry").click();
  await field(page, "What for").fill("Comic");
  await page.goto(form); // only the part after the # changes, so the page is not loaded again
  await expect(field(page, "What for")).toHaveValue("");
  await field(page, "What for").fill("Ball");
  await field(page, "Amount").fill("7");
  await button(page, "Save").click();
  await expectChild(page, "Ben");
  await expectEntries(page, "Ball +$7.00");
});

test("says when there is nothing at an address [repaint]", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Mia");
  const mia = page.url();
  for (const wrong of [`${site}#/uncle`, `${site}#/child/nobody`, `${mia}/entry/none`]) {
    await page.goto(wrong);
    await says(page, nothing);
    await expect(entries(page)).toHaveCount(0);
    await expect(button(page, "Save")).toBeHidden();
    await toAll(page);
    await expectChildren(page, ["Mia", "Ben", "Zoë & Co"]);
    await saysNot(page, nothing);
  }
});

test("takes over what the old page has saved", async ({ page, site }) => {
  await openWithOld(page, site);
  await expectChildren(page, ["Mia", "Ben", "Zoë & Co"]);
  await says(children(page).nth(0), "$22.50");
  await says(children(page).nth(1), "$0.00");
  await says(children(page).nth(2), "-$0.75");
  await says(page, "All together: $21.75");
  await open(page, "Mia");
  await expectEntries(page, "Grandma +$20.00", "Ice cream -$2.50", "Pocket money +$5.00");
  await addEntry(page, "Comic", -1);
  await expectEntries(page, "Comic -$1.00", "Grandma +$20.00", "Ice cream -$2.50", "Pocket money +$5.00");
});

test("takes the old children over only once", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Mia");
  const mia = page.url();
  for (const count of [2, 1, 0]) {
    await button(entry(page, 0), "Remove").click();
    await expect(entries(page)).toHaveCount(count);
  }
  await page.reload();
  await expectChild(page, "Mia");
  await expect(entries(page)).toHaveCount(0);
  await toAll(page);
  await expectChildren(page, ["Mia", "Ben", "Zoë & Co"]);
  await says(page, "All together: -$0.75");
  await open(page, "Mia");
  expect(page.url()).toBe(mia);
});

test("the address of an old child stays the same, also if nothing was changed", async ({ page, site }) => {
  await openWithOld(page, site);
  await open(page, "Zoë & Co");
  await link(entry(page, 0), "Change").click();
  await page.reload();
  await expect(field(page, "What for")).toHaveValue("Comic");
});

test("leaves what the old page has saved as it is", async ({ page, site }) => {
  const text = JSON.stringify(old, null, 1);
  await openWithOld(page, site, text);
  await addChild(page, "Tom");
  await open(page, "Mia");
  await addEntry(page, "Comic", -1);
  await button(entry(page, 1), "Remove").click();
  await expect(entries(page)).toHaveCount(3);
  await page.reload();
  await expect(entries(page)).toHaveCount(3);
  expect(await page.evaluate(() => localStorage.getItem("pocket-money"))).toBe(text);
});

test("starts without what the old page has saved if it is damaged", async ({ page, site }) => {
  await openWithOld(page, site, '{"Mia":[["Pocket mon');
  await addChild(page, "Ben");
  await expectChildren(page, ["Ben"]);
  await page.reload();
  await expectChildren(page, ["Ben"]);
});
