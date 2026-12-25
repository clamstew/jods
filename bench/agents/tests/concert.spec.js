const { test, expect, setCaret, caret } = require("./helpers.js");
const { button, field, says, saysNot, seen, settle, type } = require("./by-name.js");

const piece = (page, at) =>
  page.getByRole("list", { name: "Order", exact: true }).getByRole("listitem").nth(at);
const handle = (page, at) => button(piece(page, at), "Move");
/** The rows of the timetable without its head: each piece has a field for the title. */
const rows = (page) =>
  page
    .getByRole("table", { name: "Timetable", exact: true })
    .getByRole("row")
    .filter({ has: page.getByRole("textbox") });

const valuesOf = (found) => found.evaluateAll((all) => all.map((el) => el.value));
/** Both sides show these titles in this order. */
const expectOrder = (page, titles) =>
  expect
    .poll(async () => ({
      list: await valuesOf(field(page.getByRole("list", { name: "Order", exact: true }), "Title")),
      timetable: await valuesOf(field(rows(page), "Title")),
    }))
    .toEqual({ list: titles, timetable: titles });
/** The pieces begin at these times, and the last one is the end. */
const expectTimes = async (page, ...times) => {
  const end = times.pop();
  await expect
    .poll(async () =>
      Promise.all((await rows(page).all()).map(async (row) => /\d+:\d+/.exec(await seen(row))?.[0]))
    )
    .toEqual(times);
  await says(page, `End: ${end}`);
};
const expectStatus = (page, text) =>
  expect.poll(async () => (await page.getByRole("status").allTextContents()).join(" ").replace(/\s+/g, " ")).toContain(text);

async function add(page, title, minutes, player = "") {
  const count = await rows(page).count();
  await field(page, "New title").fill(title);
  await field(page, "New player").fill(player);
  await field(page, "New minutes").fill(String(minutes));
  await button(page, "Add").click();
  await expect(rows(page)).toHaveCount(count + 1);
}
/** A is 5 minutes long, B 10, C 15, D 20. */
async function addAll(page, letters = "ABCD") {
  for (const [i, letter] of [...letters].entries()) await add(page, letter, 5 * (i + 1));
}

/** Drags a piece by its handle to the far side of another one, so that it is clearly past it. */
async function drag(page, from, to, { drop = true } = {}) {
  const start = await handle(page, from).boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  const end = await piece(page, to).boundingBox();
  await page.mouse.move(start.x + start.width / 2, end.y + end.height * (to > from ? 0.8 : 0.2), { steps: 15 });
  await settle(page);
  if (drop) await page.mouse.up();
}

test.use({ viewport: { width: 1280, height: 1600 } }); // dragging does not scroll
test.beforeEach(({ page, site }) => page.goto(site));

test("adds pieces with the button and with Enter, on both sides [repaint]", async ({ page }) => {
  await add(page, "March", 5, "Ada");
  await says(rows(page).first(), "Ada");
  await expect(field(page, "New title")).toBeFocused();
  for (const name of ["New title", "New player", "New minutes"]) {
    await expect(field(page, name)).toHaveValue("");
  }
  await page.keyboard.type("Waltz");
  await field(page, "New minutes").fill("10");
  await page.keyboard.press("Enter");
  await expectOrder(page, ["March", "Waltz"]);
  await expect(field(page, "New title")).toBeFocused();
  await expect(field(piece(page, 0), "Player")).toHaveValue("Ada");
  await expect(field(piece(page, 1), "Minutes")).toHaveValue("10");
  await expectTimes(page, "19:00", "19:05", "19:15");
});

test("adds nothing without a title or without minutes", async ({ page }) => {
  for (const [title, minutes] of [["  ", "5"], ["March", ""], ["March", "0"], ["March", "-3"]]) {
    await field(page, "New title").fill(title);
    await field(page, "New minutes").fill(minutes);
    const add = button(page, "Add");
    if (await add.isEnabled()) await add.click();
  }
  await add(page, "Waltz", 3);
  await expectOrder(page, ["Waltz"]);
});

test("moves all later times when the minutes change [repaint]", async ({ page }) => {
  await addAll(page, "ABC");
  await expectTimes(page, "19:00", "19:05", "19:15", "19:30");
  await field(piece(page, 1), "Minutes").fill("12");
  await expectTimes(page, "19:00", "19:05", "19:17", "19:32");
  await field(piece(page, 0), "Minutes").fill("60");
  await expectTimes(page, "19:00", "20:00", "20:12", "20:27");
});

test("typing the minutes works, also when the field is empty for a moment", async ({ page }) => {
  await addAll(page, "AB");
  const minutes = field(piece(page, 0), "Minutes");
  await minutes.click();
  await minutes.press("ControlOrMeta+a");
  await minutes.press("Backspace");
  await expectTimes(page, "19:00", "19:00", "19:10");
  await page.keyboard.type("25", { delay: 30 });
  await expect(minutes).toBeFocused();
  await expect(minutes).toHaveValue("25");
  await expectTimes(page, "19:00", "19:25", "19:35");
});

test("counts from the start of the concert, also past midnight [repaint]", async ({ page }) => {
  await expect(field(page, "Start of the concert")).toHaveValue("19:00");
  await addAll(page, "ABC");
  await field(page, "Start of the concert").fill("09:58");
  await expectTimes(page, "09:58", "10:03", "10:13", "10:28");
  await field(page, "Start of the concert").fill("23:50");
  await expectTimes(page, "23:50", "23:55", "00:05", "00:20");
});

for (const [side, other, one, two] of [
  ["list", "timetable", (page) => piece(page, 1), (page) => rows(page).nth(1)],
  ["timetable", "list", (page) => rows(page).nth(1), (page) => piece(page, 1)],
]) {
  test(`a title typed in the ${side} appears in the ${other} at once [repaint]`, async ({ page }) => {
    for (const title of ["March", "Wltz", "Polka"]) await add(page, title, 5);
    const title = field(one(page), "Title");
    await setCaret(title, 1);
    await page.keyboard.type("a");
    await expect(field(two(page), "Title")).toHaveValue("Waltz");
    await page.keyboard.type("!");
    await expect(field(two(page), "Title")).toHaveValue("Wa!ltz");
    await expect(title).toBeFocused();
    expect(await caret(title)).toEqual([3, 3]);
    await expectOrder(page, ["March", "Wa!ltz", "Polka"]);
  });
}

test("says when a player has no break [repaint]", async ({ page }) => {
  const breaks = (...wanted) =>
    expect
      .poll(async () =>
        Promise.all((await rows(page).all()).map(async (row) => /No break/i.test(await seen(row))))
      )
      .toEqual(wanted);
  await add(page, "A", 5, "Ada");
  await add(page, "B", 5, "Bob");
  await add(page, "C", 5, "Ada");
  await add(page, "D", 5);
  await add(page, "E", 5);
  await breaks(false, false, false, false, false);
  await type(field(piece(page, 1), "Player"), "Ada");
  await says(rows(page).nth(1), "Ada");
  await breaks(false, true, true, false, false);
  await button(piece(page, 1), "Remove").click();
  await breaks(false, true, false, false);
  await handle(page, 1).focus();
  for (const key of ["Space", "ArrowDown", "Space"]) await page.keyboard.press(key);
  await expectOrder(page, ["A", "D", "C", "E"]);
  await breaks(false, false, false, false);
});

test("removes the right one of two equal pieces, on both sides [repaint]", async ({ page }) => {
  await add(page, "Solo", 5, "Ada");
  await add(page, "March", 10);
  await add(page, "Solo", 20, "Bob");
  await button(piece(page, 2), "Remove").click();
  await expectOrder(page, ["Solo", "March"]);
  await expectTimes(page, "19:00", "19:05", "19:15");
  await expect(field(piece(page, 0), "Player")).toHaveValue("Ada");
  await add(page, "Solo", 20, "Bob");
  await button(piece(page, 0), "Remove").click();
  await expectOrder(page, ["March", "Solo"]);
  await expectTimes(page, "19:00", "19:10", "19:30");
  await expect(field(piece(page, 1), "Player")).toHaveValue("Bob");
});

test("moves a piece down with the mouse [repaint]", async ({ page }) => {
  await addAll(page);
  await drag(page, 0, 2);
  await expectOrder(page, ["B", "C", "A", "D"]);
  await expectTimes(page, "19:00", "19:10", "19:25", "19:30", "19:50");
  await drag(page, 2, 3);
  await expectOrder(page, ["B", "C", "D", "A"]);
});

test("moves a piece up with the mouse [repaint]", async ({ page }) => {
  await addAll(page);
  await drag(page, 3, 1);
  await expectOrder(page, ["A", "D", "B", "C"]);
  await expectTimes(page, "19:00", "19:05", "19:25", "19:35", "19:50");
  await drag(page, 1, 0);
  await expectOrder(page, ["D", "A", "B", "C"]);
});

test("Escape ends the dragging and changes nothing", async ({ page }) => {
  await addAll(page);
  await drag(page, 0, 2, { drop: false });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await settle(page);
  await expectOrder(page, ["A", "B", "C", "D"]);
  await drag(page, 0, 1);
  await expectOrder(page, ["B", "A", "C", "D"]);
});

test("moves a piece with the keyboard, on both sides at once [repaint]", async ({ page }) => {
  await addAll(page);
  await handle(page, 0).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expectOrder(page, ["B", "A", "C", "D"]);
  await expectTimes(page, "19:00", "19:10", "19:15", "19:30", "19:50");
  await expect(handle(page, 1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expectOrder(page, ["B", "C", "A", "D"]);
  await page.keyboard.press("ArrowUp");
  await expectOrder(page, ["B", "A", "C", "D"]);
  await page.keyboard.press("Space");
  await expectOrder(page, ["B", "A", "C", "D"]);
  await expect(handle(page, 1)).toBeFocused();
});

test("stops at the ends of the list", async ({ page }) => {
  await addAll(page, "ABC");
  await handle(page, 1).focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  await expectOrder(page, ["B", "A", "C"]);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await expectOrder(page, ["A", "C", "B"]);
  await page.keyboard.press("ArrowUp");
  await expectOrder(page, ["A", "B", "C"]);
});

test("the arrow keys move nothing before and after", async ({ page }) => {
  await addAll(page, "ABC");
  await handle(page, 0).focus();
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await expectOrder(page, ["A", "B", "C"]);
  for (const key of ["Space", "ArrowDown", "Space", "ArrowDown"]) await page.keyboard.press(key);
  await settle(page);
  await expectOrder(page, ["B", "A", "C"]);
});

test("Escape puts the piece back to where it was picked up", async ({ page }) => {
  await addAll(page);
  await handle(page, 1).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expectOrder(page, ["A", "C", "D", "B"]);
  await page.keyboard.press("Escape");
  await expectOrder(page, ["A", "B", "C", "D"]);
  await expectTimes(page, "19:00", "19:05", "19:15", "19:30", "19:50");
  await expect(handle(page, 1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await settle(page);
  await expectOrder(page, ["A", "B", "C", "D"]);
});

test("says what the keys have done [repaint]", async ({ page }) => {
  await addAll(page, "ABC");
  await field(piece(page, 1), "Title").fill("Solo");
  await handle(page, 1).focus();
  await page.keyboard.press("Space");
  await expectStatus(page, "Picked up Solo, place 2 of 3");
  await page.keyboard.press("ArrowDown");
  await expectStatus(page, "Solo is now at place 3 of 3");
  await page.keyboard.press("Space");
  await expectStatus(page, "Dropped Solo at place 3 of 3");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expectStatus(page, "Solo is now at place 1 of 3");
  await page.keyboard.press("Escape");
  await expectStatus(page, "Put Solo back at place 3 of 3");
});
