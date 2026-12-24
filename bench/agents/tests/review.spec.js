// For the app in review/: one test for each planted bug, with its id in brackets.
const { test, expect, expectValues } = require("./helpers.js");

const button = (page, at, id) => page.getByTestId("item").nth(at).getByTestId(id);
async function add(page, ...names) {
  for (const name of names) {
    const count = await page.getByTestId("item").count();
    await page.getByTestId("new-item").fill(name);
    await page.getByTestId("add").click();
    await expect(page.getByTestId("item")).toHaveCount(count + 1);
  }
}

test.beforeEach(async ({ context, page, site }) => {
  await page.clock.install(); // first, so that the page counts the timers of this clock
  await context.addInitScript(() => {
    const running = new Set();
    const { setInterval, clearInterval } = window;
    window.setInterval = (...args) => {
      const id = setInterval(...args);
      running.add(id);
      return id;
    };
    window.clearInterval = (id) => {
      running.delete(id);
      clearInterval(id);
    };
    window.runningIntervals = running;
  });
  await page.goto(site);
});

test("shows the age, and it goes up", async ({ page }) => {
  await add(page, "Tent");
  await expect(button(page, 0, "age")).toHaveText("0 min");
  await page.clock.fastForward(3 * 60_000);
  await page.clock.runFor(11_000);
  await expect(button(page, 0, "age")).toHaveText("3 min");
});

test("keeps the text for the next thing", async ({ page }) => {
  await page.getByTestId("new-item").fill("Soa");
  await page.clock.runFor(500);
  await page.reload();
  await expect(page.getByTestId("new-item")).toHaveValue("Soa");
});

test("[name] a new name with the same length is kept", async ({ page }) => {
  await add(page, "Tent");
  await button(page, 0, "name").fill("Tarp");
  await button(page, 0, "name").press("Tab");
  await expectValues(page, "name", ["Tarp"]);
  await page.clock.runFor(500);
  await page.reload();
  await expectValues(page, "name", ["Tarp"]);
});

test("[row] removes only one of two things with the same name", async ({ page }) => {
  await add(page, "Sock", "Hat", "Sock");
  await button(page, 2, "remove").click();
  await expectValues(page, "name", ["Sock", "Hat"]);
});

test("[repaint] shows a change from another tab", async ({ page, context, site }) => {
  await add(page, "Tent");
  const other = await context.newPage();
  await other.goto(site);
  await expect(other.getByTestId("item")).toHaveCount(1); // an app may save a moment later
  await add(other, "Soap");
  await expectValues(page, "name", ["Tent", "Soap"]);
});

test("[leak] a removed row leaves no timer behind", async ({ page }) => {
  const running = () => page.evaluate(() => window.runningIntervals.size);
  const before = await running();
  await add(page, "A", "B", "C");
  for (let i = 0; i < 3; i++) await button(page, 0, "remove").click();
  await expect(page.getByTestId("item")).toHaveCount(0);
  await expect.poll(running).toBe(before);
});

test("[undo] takes back one of two quick changes", async ({ page }) => {
  await add(page, "A", "B");
  await page.clock.runFor(1_000);
  await page.getByTestId("packed").evaluateAll(async (boxes) => {
    for (const box of boxes) {
      box.click();
      await new Promise((done) => queueMicrotask(done));
    }
  });
  await expect(page.getByTestId("left")).toHaveText("0 left");
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("left")).toHaveText("1 left");
});

test("[overwrite] typing the next thing does not touch the saved list", async ({ page }) => {
  await add(page, "Tent");
  await page.clock.runFor(500);
  await page.getByTestId("new-item").pressSequentially("Soap");
  await page.clock.runFor(500);
  await page.reload();
  await expectValues(page, "name", ["Tent"]);
});
