const { test: base, expect, expectTexts } = require("./helpers.js");
const { ShopApi, tea } = require("./shop-api.js");

const test = base.extend({
  api: async ({ page, site }, use) => {
    await page.clock.install();
    const api = new ShopApi();
    for (let i = 1; i <= 45; i++) api.products.push(tea(`c${i}`, `Cup ${i}`, 100 + i, 9));
    for (let i = 1; i <= 25; i++) api.products.push(tea(`j${i}`, `Jar ${i}`, 200 + i, 9));
    await api.start(page, site);
    await use(api);
  },
});

const cups = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `Cup ${from + i}`);
const jars = (from, to) => cups(from, to).map((name) => name.replace("Cup", "Jar"));
const more = (page) => page.getByTestId("more");
const total = (page, text) => expect(page.getByTestId("total")).toHaveText(text);

async function put(page, text, name, times = 1) {
  await page.getByTestId("search").fill(text);
  await expectTexts(page, "result-name", [name]);
  for (let i = 0; i < times; i++) await page.getByTestId("add-to-basket").click();
}
async function apply(page, code) {
  await page.getByTestId("code").fill(code);
  await page.getByTestId("apply-code").click();
}

test("adds more results below, until there are none [repaint]", async ({ page, api }) => {
  await page.getByTestId("search").fill("cup");
  await expectTexts(page, "result-name", cups(1, 20));
  await more(page).click();
  await expectTexts(page, "result-name", cups(1, 40));
  await more(page).click();
  await expectTexts(page, "result-name", cups(1, 45));
  await expect(more(page)).toBeHidden();
  await page.getByTestId("search").fill("jar");
  await expectTexts(page, "result-name", jars(1, 20));
  await expect(more(page)).toBeVisible();
});

test("a late next page does not mix with a new search", async ({ page, api }) => {
  await page.getByTestId("search").fill("cup");
  await expectTexts(page, "result-name", cups(1, 20));
  api.hold = (q, number) => number === 2;
  await more(page).click();
  const late = await api.asked("cup", 2);
  await page.getByTestId("search").fill("jar");
  await expectTexts(page, "result-name", jars(1, 20));
  await late.answer();
  await page.waitForTimeout(150);
  await expectTexts(page, "result-name", jars(1, 20));
  await more(page).click();
  await (await api.asked("jar", 2)).answer();
  await expectTexts(page, "result-name", jars(1, 25));
});

test("a discount lowers the total, also of a later basket [repaint]", async ({ page, api }) => {
  await put(page, "green", "Green tea");
  await apply(page, "TEA10");
  await total(page, "$3.15");
  await page.getByTestId("quantity").fill("3");
  await total(page, "$9.45");
});

test("a wrong code says so and changes nothing", async ({ page, api }) => {
  await put(page, "green", "Green tea");
  await apply(page, "TEA10");
  await total(page, "$3.15");
  await apply(page, "NOPE");
  await expect(page.getByTestId("code-error")).toBeVisible();
  await total(page, "$3.15");
  await apply(page, "TEA10");
  await expect(page.getByTestId("code-error")).toBeHidden();
  await total(page, "$3.15");
});

test("sends the code once, then the discount is gone", async ({ page, api }) => {
  await put(page, "green", "Green tea");
  await page.getByTestId("email").fill("ada@example.com");
  await apply(page, "TEA10");
  await total(page, "$3.15");
  await page.getByTestId("send").click();
  await expect(page.getByTestId("order-number")).toContainText("A-1");
  expect(api.orders[0].code).toBe("TEA10");
  await page.getByTestId("add-to-basket").click();
  await total(page, "$3.50");
  await page.getByTestId("email").fill("ada@example.com");
  await page.getByTestId("send").click();
  await expect(page.getByTestId("order-number")).toContainText("A-2");
  expect(api.orders[1].code ?? "").toBe("");
});

test("keeps the order after a reload, and not after it was sent", async ({ page, api }) => {
  await put(page, "green", "Green tea", 2);
  await page.getByTestId("email").fill("ada@example.com");
  await page.getByTestId("note").fill("Ring twice");
  await page.reload();
  await expectTexts(page, "line-name", ["Green tea"]);
  await expect(page.getByTestId("quantity")).toHaveValue("2");
  await expect(page.getByTestId("email")).toHaveValue("ada@example.com");
  await expect(page.getByTestId("note")).toHaveValue("Ring twice");
  await expect(page.getByTestId("result")).toHaveCount(0);
  await total(page, "$7.00");
  await page.getByTestId("send").click();
  await expect(page.getByTestId("order-number")).toBeVisible();
  await page.reload();
  await total(page, "$0.00");
  await expect(page.getByTestId("line")).toHaveCount(0);
  await expect(page.getByTestId("note")).toHaveValue("");
});
