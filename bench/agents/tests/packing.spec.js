const {
  test, expect, values, expectValues, setCaret, caret, fillStorage, damageStorage,
} = require("./helpers.js");

const long = "Blanket ".repeat(40).trim();

async function add(page, ...names) {
  for (const name of names) {
    const count = await page.getByTestId("item").count();
    await page.getByTestId("new-item").fill(name);
    await page.getByTestId("add").click();
    await expect(page.getByTestId("item")).toHaveCount(count + 1);
  }
}
const row = (page, at) => page.getByTestId("item").nth(at);
const button = (page, at, id) => row(page, at).getByTestId(id);
const left = (page, count) => expect(page.getByTestId("left")).toHaveText(`${count} left`);

/** Renames the way a user does: click, type, leave the field. */
async function rename(page, at, text) {
  const field = button(page, at, "name");
  await field.click();
  await field.press("ControlOrMeta+a");
  await field.pressSequentially(text);
  await field.press("Tab");
}

test.beforeEach(({ page, site }) => page.goto(site));

test("adds with the button and with Enter, ready for the next one", async ({ page }) => {
  await add(page, "Tent");
  await expect(page.getByTestId("new-item")).toHaveValue("");
  await page.getByTestId("new-item").pressSequentially("  Soap ");
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["Tent", "Soap"]);
  await expect(page.getByTestId("new-item")).toHaveValue("");
  await expect(page.getByTestId("new-item")).toBeFocused();
  await page.keyboard.type("Map");
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["Tent", "Soap", "Map"]);
});

test("adds nothing for a blank text", async ({ page }) => {
  await page.getByTestId("new-item").fill("   ");
  await page.getByTestId("new-item").press("Enter");
  await page.getByTestId("add").click();
  await add(page, "Tent");
  await expectValues(page, "name", ["Tent"]);
});

test("counts what is not packed [repaint]", async ({ page }) => {
  await left(page, 0);
  await add(page, "Tent", "Soap", "Map");
  await left(page, 3);
  await button(page, 1, "packed").click();
  await left(page, 2);
  await button(page, 0, "remove").click();
  await left(page, 1);
  await button(page, 0, "packed").click();
  await left(page, 2);
});

test("moves up and down, and stops at the ends", async ({ page }) => {
  await add(page, "A", "B", "C");
  await button(page, 0, "down").click();
  await expectValues(page, "name", ["B", "A", "C"]);
  await button(page, 2, "up").click();
  await expectValues(page, "name", ["B", "C", "A"]);
  await button(page, 0, "up").click({ force: true, timeout: 500 }).catch(() => {});
  await button(page, 2, "down").click({ force: true, timeout: 500 }).catch(() => {});
  await expectValues(page, "name", ["B", "C", "A"]);
});

test("moves twice with the keyboard, down and up", async ({ page }) => {
  await add(page, "A", "B", "C", "D");
  await button(page, 0, "down").focus();
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["B", "A", "C", "D"]);
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["B", "C", "A", "D"]);
  await button(page, 3, "up").focus();
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["B", "C", "D", "A"]);
  await page.keyboard.press("Enter");
  await expectValues(page, "name", ["B", "D", "C", "A"]);
});

test("keeps list, order, names and packed after a reload", async ({ page }) => {
  await add(page, "A", "B", "C");
  await button(page, 0, "down").click();
  // Without this, the next click comes before a library that draws in the next frame has moved the row.
  await expectValues(page, "name", ["B", "A", "C"]);
  await button(page, 0, "packed").click();
  await rename(page, 2, "Cup");
  await expectValues(page, "name", ["B", "A", "Cup"]);
  await page.reload();
  await expectValues(page, "name", ["B", "A", "Cup"]);
  await expect(button(page, 0, "packed")).toBeChecked();
  await expect(button(page, 1, "packed")).not.toBeChecked();
  await left(page, 2);
});

test("keeps a change made right before the reload", async ({ page }) => {
  await add(page, "Tent");
  await button(page, 0, "packed").click();
  await left(page, 0); // nobody reloads before the page shows the change, a few milliseconds after the click
  await page.reload();
  await expectValues(page, "name", ["Tent"]);
  await expect(button(page, 0, "packed")).toBeChecked();
});

test("undo after a reload does not empty the list", async ({ page }) => {
  await add(page, "A", "B");
  await page.reload();
  await expectValues(page, "name", ["A", "B"]);
  await button(page, 0, "packed").click();
  await page.getByTestId("undo").click();
  await expect(button(page, 0, "packed")).not.toBeChecked();
  await expectValues(page, "name", ["A", "B"]);
  // Steps from before the reload may be gone or still there. One of them took away B, not both.
  const undo = page.getByTestId("undo");
  if (await undo.isEnabled()) await undo.click();
  await expect.poll(() => values(page, "name")).toContain("A");
});

test("undoes and redoes adding and moving [repaint]", async ({ page }) => {
  await add(page, "A", "B");
  await button(page, 0, "down").click();
  await expectValues(page, "name", ["B", "A"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A", "B"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A"]);
  await left(page, 1);
  await page.getByTestId("redo").click();
  await page.getByTestId("redo").click();
  await expectValues(page, "name", ["B", "A"]);
});

test("undoes packing and removing, back in the old place [repaint]", async ({ page }) => {
  await add(page, "A", "B", "C");
  await button(page, 1, "packed").click();
  await button(page, 1, "remove").click();
  await expectValues(page, "name", ["A", "C"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A", "B", "C"]);
  await expect(button(page, 1, "packed")).toBeChecked();
  await page.getByTestId("undo").click();
  await expect(button(page, 1, "packed")).not.toBeChecked();
  await left(page, 3);
  await page.getByTestId("redo").click();
  await expect(button(page, 1, "packed")).toBeChecked();
});

test("undoes a new name in one step [repaint]", async ({ page }) => {
  await add(page, "Tent", "Soap");
  await rename(page, 0, "Big tent");
  await rename(page, 1, "Shampoo");
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["Big tent", "Soap"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["Tent", "Soap"]);
  await page.getByTestId("redo").click();
  await expectValues(page, "name", ["Big tent", "Soap"]);
});

test("enables undo and redo only when they can do something [repaint]", async ({ page }) => {
  const undo = page.getByTestId("undo");
  const redo = page.getByTestId("redo");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await add(page, "A");
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();
  await add(page, "B");
  await expect(redo).toBeDisabled();
  await expectValues(page, "name", ["B"]);
});

test("entering and leaving a name is not a step for undo", async ({ page }) => {
  await add(page, "A", "B");
  await button(page, 0, "name").click();
  await button(page, 1, "name").click();
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A"]);
});

test("shows changes from another tab [repaint]", async ({ page, context, site }) => {
  await add(page, "A", "B");
  const other = await context.newPage();
  await other.goto(site);
  await expectValues(other, "name", ["A", "B"]);
  await add(other, "C");
  await button(other, 0, "packed").click();
  await expectValues(page, "name", ["A", "B", "C"]);
  await expect(button(page, 0, "packed")).toBeChecked();
  await left(page, 2);
  await button(page, 1, "remove").click();
  await expectValues(other, "name", ["A", "C"]);
  await left(other, 1);
});

test("typing goes on while another tab changes the list", async ({ page, context, site }) => {
  await add(page, "Tent");
  const other = await context.newPage();
  await other.goto(site);
  await expectValues(other, "name", ["Tent"]); // an app may save a moment later
  const name = button(page, 0, "name");
  await setCaret(name, 2);
  await page.keyboard.type("XY");
  await add(other, "Soap");
  await expect(page.getByTestId("item")).toHaveCount(2);
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("TeXYnt");
  expect(await caret(name)).toEqual([4, 4]);
  await page.keyboard.type("Z");
  await page.keyboard.press("Tab");
  await expectValues(page, "name", ["TeXYZnt", "Soap"]);
  await expectValues(other, "name", ["TeXYZnt", "Soap"]);
});

test("still works when the storage is full [repaint]", async ({ page }) => {
  await add(page, "A");
  await fillStorage(page);
  await add(page, long);
  await expectValues(page, "name", ["A", long]);
  await left(page, 2);
  await button(page, 0, "packed").click();
  await left(page, 1);
  await button(page, 0, "down").click();
  await expectValues(page, "name", [long, "A"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A", long]);
});

// One test for both kinds of damage, so that one missing check does not count twice.
test("starts and saves again when the saved list is damaged", async ({ page, site }) => {
  for (const how of ["cut", "changed"]) {
    await add(page, "A", `Before ${how}`);
    await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage))).toContain(`Before ${how}`);
    await damageStorage(page, site, how);
    await add(page, `After ${how}`);
    await expect.poll(() => values(page, "name")).toContain(`After ${how}`);
    await page.reload();
    await expect.poll(() => values(page, "name")).toContain(`After ${how}`);
    const box = button(page, 0, "packed");
    const before = await box.isChecked(); // an app may save what it can of the damaged list
    await box.click();
    await expect(box).toBeChecked({ checked: !before });
  }
});
