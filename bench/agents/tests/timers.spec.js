const {
  test, expect, values, expectText, expectValues, setCaret, caret, fillStorage, damageStorage,
} = require("./helpers.js");

const row = (page, at) => page.getByTestId("timer").nth(at);
const part = (page, at, id) => row(page, at).getByTestId(id);

async function start(page, name, minutes) {
  const count = await page.getByTestId("timer").count();
  await page.getByTestId("new-name").fill(name);
  await page.getByTestId("new-minutes").fill(String(minutes));
  await page.getByTestId("start").click();
  await expect(page.getByTestId("timer")).toHaveCount(count + 1);
}

const seconds = (text) => {
  const [, m, s] = /(\d+):(\d\d)$/.exec(text.trim()) ?? [];
  return Number(m) * 60 + Number(s);
};
/**
 * The time in this text is right. The clock of the page runs on while the test does its work,
 * so the time may be lower by as much as the test has taken so far.
 */
let opened = 0;
const near = (locator, wanted) =>
  expect
    .poll(async () => {
      const got = seconds(await locator.textContent());
      const late = 2 + (Date.now() - opened) / 1000;
      return got <= wanted && got >= wanted - late ? "right" : got;
    }, `${wanted} seconds left`)
    .toBe("right");
const timeLeft = (page, at, wanted) => near(part(page, at, "time-left"), wanted);

/** The page is closed for this long. */
async function closeFor(page, site, ms) {
  await page.goto(`${site}not-there`);
  await page.clock.fastForward(ms);
  await page.goto(site);
}

test.beforeEach(async ({ page, site }) => {
  opened = Date.now();
  await page.clock.install();
  await page.goto(site);
});

test("starts timers with the button and with Enter, and counts down [repaint]", async ({ page }) => {
  await expect(page.getByTestId("next")).toHaveText("Nothing is running");
  await start(page, "Rice", 12);
  await page.getByTestId("new-name").fill("Eggs");
  await page.getByTestId("new-minutes").fill("0.5");
  await page.getByTestId("new-minutes").press("Enter");
  await expectValues(page, "name", ["Rice", "Eggs"]);
  await expect(page.getByTestId("new-name")).toHaveValue("");
  await expect(page.getByTestId("new-minutes")).toHaveValue("");
  await timeLeft(page, 0, 12 * 60);
  await timeLeft(page, 1, 30);
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 12 * 60 - 10);
  await timeLeft(page, 1, 20);
  await page.clock.runFor(12_000);
  await expectText(part(page, 1, "time-left"), /^0:0\d$/);
});

test("starts nothing without a name or without time", async ({ page }) => {
  for (const [name, minutes] of [["  ", "5"], ["Eggs", "0"], ["Eggs", ""], ["Eggs", "-1"]]) {
    await page.getByTestId("new-name").fill(name);
    await page.getByTestId("new-minutes").fill(minutes);
    const button = page.getByTestId("start");
    if (await button.isEnabled()) await button.click();
  }
  await start(page, "Tea", 3);
  await expectValues(page, "name", ["Tea"]);
});

test("shows the real time after the computer slept", async ({ page }) => {
  await start(page, "Rice", 12);
  await start(page, "Eggs", 5);
  await page.clock.fastForward(3 * 60_000);
  await page.clock.runFor(1_000);
  await timeLeft(page, 0, 9 * 60 - 1);
  await timeLeft(page, 1, 2 * 60 - 1);
  await page.clock.fastForward(4 * 60_000);
  await page.clock.runFor(1_000);
  await expect(part(page, 1, "time-left")).toHaveText("0:00");
  await expect(part(page, 1, "done")).toBeVisible();
  await timeLeft(page, 0, 5 * 60 - 2);
});

test("is done at 0:00 while others go on [repaint]", async ({ page }) => {
  await start(page, "Tea", 0.5);
  await start(page, "Rice", 2);
  await expect(page.getByTestId("done")).toHaveCount(0);
  await page.clock.runFor(32_000);
  await expect(part(page, 0, "done")).toBeVisible();
  await expect(part(page, 0, "time-left")).toHaveText("0:00");
  await expect(part(page, 0, "pause")).toHaveCount(0);
  await page.clock.runFor(5_000);
  await expect(part(page, 0, "time-left")).toHaveText("0:00");
  await timeLeft(page, 1, 2 * 60 - 37);
  await expect(part(page, 1, "done")).toHaveCount(0);
});

test("goes on ticking after all timers were done", async ({ page }) => {
  await start(page, "Tea", 0.5);
  await page.clock.runFor(32_000);
  await expect(part(page, 0, "done")).toBeVisible();
  await start(page, "Rice", 2);
  await page.clock.runFor(20_000);
  await timeLeft(page, 1, 100);
});

test("pauses and goes on from there [repaint]", async ({ page }) => {
  await start(page, "Rice", 10);
  await start(page, "Eggs", 5);
  await page.clock.runFor(10_000);
  await expect(part(page, 0, "pause")).toHaveText("Pause");
  await part(page, 0, "pause").click();
  await expect(part(page, 0, "pause")).toHaveText("Resume");
  await page.clock.fastForward(60_000);
  await page.clock.runFor(1_000);
  await timeLeft(page, 0, 590);
  await timeLeft(page, 1, 229);
  await part(page, 0, "pause").click();
  await expect(part(page, 0, "pause")).toHaveText("Pause");
  await page.clock.runFor(20_000);
  await timeLeft(page, 0, 570);
});

test("names the next timer, also after a pause and a remove [repaint]", async ({ page }) => {
  const next = page.getByTestId("next");
  await start(page, "Rice", 12);
  await expectText(next, /^Next: Rice in (12:00|11:5\d)$/);
  await start(page, "Eggs", 5);
  await expectText(next, /^Next: Eggs in (5:00|4:5\d)$/);
  await start(page, "Soup", 8);
  await part(page, 1, "pause").click();
  await expectText(next, /^Next: Soup in/);
  await part(page, 2, "remove").click();
  await expectText(next, /^Next: Rice in/);
  await part(page, 0, "pause").click();
  await expect(next).toHaveText("Nothing is running");
  await part(page, 1, "pause").click();
  await expectText(next, /^Next: Eggs in/);
});

test("names the next one when a timer gets done [repaint]", async ({ page }) => {
  const next = page.getByTestId("next");
  await start(page, "Tea", 0.5);
  await start(page, "Rice", 1.5);
  await expect(next).toContainText("Tea");
  await page.clock.runFor(32_000);
  await expectText(next, /^Next: Rice in (0:[45]\d|1:00)$/);
  await near(next, 58);
  await page.clock.runFor(65_000);
  await expect(next).toHaveText("Nothing is running");
});

test("a name can be changed while the timer runs", async ({ page }) => {
  await start(page, "Eggs", 5);
  const name = part(page, 0, "name");
  await setCaret(name, 2);
  await page.keyboard.type("X");
  await page.clock.runFor(3_000);
  await page.keyboard.type("Y");
  await page.clock.runFor(2_000);
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("EgXYgs");
  expect(await caret(name)).toEqual([4, 4]);
  await timeLeft(page, 0, 295);
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("next")).toContainText("EgXYgs");
  await expectValues(page, "name", ["EgXYgs"]);
});

test("a button keeps the focus while time goes on", async ({ page }) => {
  await start(page, "Eggs", 5);
  await part(page, 0, "pause").focus();
  await page.clock.runFor(3_000);
  await expect(part(page, 0, "pause")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(part(page, 0, "pause")).toHaveText("Resume");
  await expect(part(page, 0, "pause")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(part(page, 0, "pause")).toHaveText("Pause");
});

test("typed text in the form stays while time goes on", async ({ page }) => {
  await start(page, "Eggs", 5);
  const name = page.getByTestId("new-name");
  await page.getByTestId("new-minutes").fill("7");
  await name.fill("Rce");
  await setCaret(name, 1);
  await page.clock.runFor(3_000);
  await page.keyboard.type("i");
  await expect(name).toHaveValue("Rice");
  await expect(page.getByTestId("new-minutes")).toHaveValue("7");
});

test("moves timers with their time and state", async ({ page }) => {
  await start(page, "A", 10);
  await start(page, "B", 5);
  await start(page, "C", 3);
  await part(page, 1, "pause").click();
  await part(page, 1, "up").click();
  await expectValues(page, "name", ["B", "A", "C"]);
  await part(page, 1, "down").click();
  await expectValues(page, "name", ["B", "C", "A"]);
  await expect(part(page, 0, "pause")).toHaveText("Resume");
  await expect(part(page, 1, "pause")).toHaveText("Pause");
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 300);
  await timeLeft(page, 1, 170);
  await timeLeft(page, 2, 590);
});

test("brings a removed timer back as if it had never been away [repaint]", async ({ page }) => {
  await start(page, "A", 10);
  await start(page, "B", 5);
  await start(page, "C", 3);
  await expect(page.getByTestId("undo-remove")).toBeHidden();
  await part(page, 1, "remove").click();
  await expectValues(page, "name", ["A", "C"]);
  await page.clock.runFor(3_000);
  await page.getByTestId("undo-remove").click();
  await expectValues(page, "name", ["A", "B", "C"]);
  await timeLeft(page, 1, 297);
  await expect(page.getByTestId("undo-remove")).toBeHidden();
});

test("offers to undo a remove for 5 seconds, counted from the last one", async ({ page }) => {
  const undo = page.getByTestId("undo-remove");
  await start(page, "A", 10);
  await start(page, "B", 5);
  await part(page, 0, "remove").click();
  await page.clock.runFor(3_000);
  await expect(undo).toBeVisible();
  await part(page, 0, "remove").click();
  await expect(page.getByTestId("timer")).toHaveCount(0);
  await page.clock.runFor(3_000);
  await expect(undo).toBeVisible();
  await page.clock.runFor(3_000);
  await expect(undo).toBeHidden();
  await start(page, "C", 5);
  await part(page, 0, "remove").click();
  await undo.click();
  await expectValues(page, "name", ["C"]);
});

test("has the right times after the page was closed", async ({ page, site }) => {
  await start(page, "Rice", 12);
  await start(page, "Eggs", 5);
  await start(page, "Tea", 1);
  await part(page, 1, "pause").click();
  await part(page, 0, "down").click();
  await expectValues(page, "name", ["Eggs", "Rice", "Tea"]);
  await page.clock.runFor(1_000);
  await closeFor(page, site, 2 * 60_000);
  await expectValues(page, "name", ["Eggs", "Rice", "Tea"]);
  await timeLeft(page, 0, 300);
  await expect(part(page, 0, "pause")).toHaveText("Resume");
  await timeLeft(page, 1, 10 * 60 - 1);
  await expect(part(page, 2, "done")).toBeVisible();
  await expect(part(page, 2, "time-left")).toHaveText("0:00");
  await part(page, 0, "pause").click();
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 290);
});

test("still works when the storage is full [repaint]", async ({ page }) => {
  await start(page, "Rice", 12);
  await fillStorage(page);
  const long = "Soup ".repeat(60).trim();
  await start(page, long, 5);
  await expectValues(page, "name", ["Rice", long]);
  await page.clock.runFor(10_000);
  await timeLeft(page, 0, 710);
  await timeLeft(page, 1, 290);
  await part(page, 0, "pause").click();
  await expect(part(page, 0, "pause")).toHaveText("Resume");
  await part(page, 1, "remove").click();
  await expectValues(page, "name", ["Rice"]);
});

// One test for both kinds of damage, so that one missing check does not count twice.
test("starts and saves again when what was saved is damaged", async ({ page, site }) => {
  for (const how of ["cut", "changed"]) {
    await start(page, "Rice", 12);
    await start(page, "Eggs", 5);
    await page.clock.runFor(1_000);
    await damageStorage(page, site, how);
    await start(page, `After ${how}`, 3);
    await expect.poll(() => values(page, "name")).toContain(`After ${how}`);
    await page.clock.runFor(1_000);
    await page.reload();
    await expect.poll(() => values(page, "name")).toContain(`After ${how}`);
  }
});
