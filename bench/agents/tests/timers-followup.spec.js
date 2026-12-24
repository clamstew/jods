const { test, expect, expectValues } = require("./helpers.js");

const part = (page, at, id) => page.getByTestId("timer").nth(at).getByTestId(id);

async function start(page, name, minutes) {
  const count = await page.getByTestId("timer").count();
  await page.getByTestId("new-name").fill(name);
  await page.getByTestId("new-minutes").fill(String(minutes));
  await page.getByTestId("start").click();
  await expect(page.getByTestId("timer")).toHaveCount(count + 1);
}
// The clock of the page runs on while the test does its work.
let opened = 0;
const timeLeft = (page, at, wanted) =>
  expect
    .poll(async () => {
      const [m, s] = (await part(page, at, "time-left").textContent()).trim().split(":");
      const got = Number(m) * 60 + Number(s);
      return got <= wanted && got >= wanted - 2 - (Date.now() - opened) / 1000 ? "right" : got;
    }, `${wanted} seconds left`)
    .toBe("right");
const pauseTexts = (page, wanted) =>
  expect
    .poll(() => page.getByTestId("pause").evaluateAll((all) => all.map((el) => el.textContent.trim())))
    .toEqual(wanted);

test.beforeEach(async ({ page, site }) => {
  opened = Date.now();
  await page.clock.install();
  await page.goto(site);
});

test("adds a minute to running and paused timers [repaint]", async ({ page }) => {
  await start(page, "Rice", 5);
  await start(page, "Eggs", 3);
  await part(page, 1, "pause").click();
  await part(page, 0, "plus").click();
  await part(page, 1, "plus").click();
  await part(page, 1, "plus").click();
  await timeLeft(page, 0, 360);
  await timeLeft(page, 1, 300);
  await pauseTexts(page, ["Pause", "Resume"]);
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 350);
  await timeLeft(page, 1, 300);
});

test("a done timer starts again with one minute", async ({ page }) => {
  await start(page, "Tea", 0.5);
  await page.clock.runFor(60_000);
  await expect(part(page, 0, "done")).toBeVisible();
  await part(page, 0, "plus").click();
  await expect(part(page, 0, "done")).toBeHidden();
  await timeLeft(page, 0, 60);
  await expect(part(page, 0, "pause")).toHaveText("Pause");
  await expect(page.getByTestId("next")).toContainText("Tea");
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 50);
});

test("pauses all, and resumes only those [repaint]", async ({ page }) => {
  const all = page.getByTestId("pause-all");
  await expect(all).toBeDisabled();
  await start(page, "A", 5);
  await start(page, "B", 5);
  await start(page, "C", 5);
  await part(page, 1, "pause").click();
  await expect(all).toHaveText("Pause all");
  await all.click();
  await pauseTexts(page, ["Resume", "Resume", "Resume"]);
  await expect(page.getByTestId("next")).toHaveText("Nothing is running");
  await page.clock.runFor(10_000);
  await expect(all).toHaveText("Resume all");
  await all.click();
  await pauseTexts(page, ["Pause", "Resume", "Pause"]);
  await expect(all).toHaveText("Pause all");
  await timeLeft(page, 0, 300);
});

test("resume all works after a reload, and leaves out what is gone", async ({ page }) => {
  await start(page, "A", 5);
  await start(page, "B", 5);
  await start(page, "C", 5);
  await part(page, 2, "pause").click();
  await page.getByTestId("pause-all").click();
  await pauseTexts(page, ["Resume", "Resume", "Resume"]);
  await part(page, 0, "remove").click();
  await page.clock.runFor(1_000);
  await page.reload();
  await expect(page.getByTestId("pause-all")).toHaveText("Resume all");
  await page.getByTestId("pause-all").click();
  await expectValues(page, "name", ["B", "C"]);
  await pauseTexts(page, ["Pause", "Resume"]);
});

test("sorts once by time left", async ({ page }) => {
  await start(page, "Rice", 12);
  await start(page, "Tea", 0.5);
  await start(page, "Soup", 8);
  await start(page, "Eggs", 5);
  await part(page, 3, "pause").click();
  await page.clock.runFor(35_000);
  await page.getByTestId("sort").click();
  await expectValues(page, "name", ["Tea", "Eggs", "Soup", "Rice"]);
  await part(page, 3, "up").click();
  await expectValues(page, "name", ["Tea", "Eggs", "Rice", "Soup"]);
  await start(page, "Bread", 1);
  await expectValues(page, "name", ["Tea", "Eggs", "Rice", "Soup", "Bread"]);
  await page.clock.runFor(2_000);
  await expectValues(page, "name", ["Tea", "Eggs", "Rice", "Soup", "Bread"]);
});
