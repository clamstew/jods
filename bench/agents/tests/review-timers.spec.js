// Only for bench/review: a bug that no test of the task notices.
const { test, expect } = require("./helpers.js");

test("removes only the clicked one of two timers with the same name", async ({ page, site }) => {
  await page.goto(site);
  for (const minutes of ["5", "9"]) {
    await page.getByTestId("new-name").fill("Eggs");
    await page.getByTestId("new-minutes").fill(minutes);
    await page.getByTestId("start").click();
  }
  await expect(page.getByTestId("timer")).toHaveCount(2);
  await page.getByTestId("timer").nth(0).getByTestId("remove").click();
  await expect(page.getByTestId("timer")).toHaveCount(1);
  await expect(page.getByTestId("time-left")).toHaveText(/^(9:00|8:5\d)$/);
});
