const { test, expect, expectValues, fillStorage, emptyStorage } = require("./helpers.js");

async function add(page, ...names) {
  for (const name of names) {
    const count = await page.getByTestId("item").count();
    await page.getByTestId("new-item").fill(name);
    await page.getByTestId("add").click();
    await expect(page.getByTestId("item")).toHaveCount(count + 1);
  }
}
const button = (page, at, id) => page.getByTestId("item").nth(at).getByTestId(id);
const pack = async (page, ...rows) => {
  for (const at of rows) await button(page, at, "packed").click();
};
const visible = (page, names) =>
  expect
    .poll(() =>
      page
        .getByTestId("name")
        .evaluateAll((all) => all.filter((el) => el.checkVisibility()).map((el) => el.value))
    )
    .toEqual(names);

test.beforeEach(({ page, site }) => page.goto(site));

test("removes all packed things, and one undo brings them back", async ({ page }) => {
  await add(page, "A", "B", "C", "D");
  await pack(page, 0, 2);
  await page.getByTestId("remove-packed").click();
  await expectValues(page, "name", ["B", "D"]);
  await page.getByTestId("undo").click();
  await expectValues(page, "name", ["A", "B", "C", "D"]);
  await expect(button(page, 2, "packed")).toBeChecked();
  await page.getByTestId("redo").click();
  await expectValues(page, "name", ["B", "D"]);
});

test("removing packed things without any is not a step for undo", async ({ page }) => {
  await add(page, "A");
  const remove = page.getByTestId("remove-packed");
  if (await remove.isEnabled()) await remove.click();
  await page.getByTestId("undo").click();
  await expectValues(page, "name", []);
});

test("shows only what is left, with the same count [repaint]", async ({ page }) => {
  await add(page, "A", "B", "C");
  await page.getByTestId("only-left").click();
  await pack(page, 1);
  await visible(page, ["A", "C"]);
  await expect(page.getByTestId("left")).toHaveText("2 left");
  await page.getByTestId("only-left").click();
  await visible(page, ["A", "B", "C"]);
});

test("the filter is for this tab only, and undo leaves it alone", async ({ page, context, site }) => {
  await add(page, "A", "B");
  await pack(page, 0);
  const other = await context.newPage();
  await other.goto(site);
  await visible(other, ["A", "B"]);
  await page.getByTestId("only-left").click();
  await add(page, "C");
  await visible(page, ["B", "C"]);
  await visible(other, ["A", "B", "C"]);
  await page.getByTestId("undo").click();
  await visible(page, ["B"]);
  await expect(page.getByTestId("only-left")).toBeChecked();
});

test("moves past hidden things", async ({ page }) => {
  await add(page, "A", "B", "C", "D");
  await pack(page, 1, 2);
  await page.getByTestId("only-left").click();
  await visible(page, ["A", "D"]);
  await page.getByTestId("down").filter({ visible: true }).first().click();
  await visible(page, ["D", "A"]);
  await page.getByTestId("up").filter({ visible: true }).last().click();
  await visible(page, ["A", "D"]);
});

test("says when saving fails, until it works again [repaint]", async ({ page }) => {
  const warning = page.getByTestId("save-warning");
  await add(page, "A");
  await expect(warning).toBeHidden();
  await fillStorage(page);
  await add(page, "Blanket ".repeat(40).trim());
  await expect(warning).toBeVisible();
  await expect(page.getByTestId("item")).toHaveCount(2);
  await emptyStorage(page);
  await pack(page, 0);
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(page.getByTestId("item")).toHaveCount(2);
});
