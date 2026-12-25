const { test: base, expect, expectTexts, setCaret, caret } = require("./helpers.js");
const { ShopApi } = require("./shop-api.js");

const test = base.extend({
  api: async ({ page, site }, use) => {
    await page.clock.install();
    const api = new ShopApi();
    await api.start(page, site);
    await use(api);
  },
});

/**
 * For `hold`. The tests answer the first page of a search. The API has more pages, and an app may read
 * them all before it shows something, so the others are answered at once.
 */
const firstPage = (q, number) => number === 1;
const settle = (page) => page.waitForTimeout(150);
const search = (page) => page.getByTestId("search");
const line = (page, at, id) => page.getByTestId("line").nth(at).getByTestId(id);
const total = (page, text) => expect(page.getByTestId("total")).toHaveText(text);

async function find(page, text, ...names) {
  await search(page).fill(text);
  await expectTexts(page, "result-name", names);
}
const put = (page, at) => page.getByTestId("add-to-basket").nth(at).click();

async function fillOrder(page) {
  await find(page, "green", "Green tea");
  await put(page, 0);
  await put(page, 0);
  await page.getByTestId("email").fill("ada@example.com");
  await page.getByTestId("note").fill("Ring twice");
}

test("finds products while typing", async ({ page, api }) => {
  await expect(page.getByTestId("result")).toHaveCount(0);
  await expect(page.getByTestId("no-results")).toBeHidden();
  await search(page).pressSequentially("tea", { delay: 30 });
  await expectTexts(page, "result-name", ["Green tea", "Black tea", "Teapot"]);
  await expectTexts(page, "result-price", ["$3.50", "$10.00", "$24.99"]);
  await expectTexts(page, "result-stock", ["12 in stock", "3 in stock", "1 in stock"]);
  await expect(page.getByTestId("searching")).toBeHidden();
  await find(page, "mint", "Mint <b>fresh</b> & co");
});

test("says when nothing was found, and shows nothing for an empty field", async ({ page, api }) => {
  await search(page).fill("coffee");
  await expect(page.getByTestId("no-results")).toBeVisible();
  await find(page, "black", "Black tea");
  await expect(page.getByTestId("no-results")).toBeHidden();
  await search(page).fill("");
  await expect(page.getByTestId("result")).toHaveCount(0);
  await expect(page.getByTestId("no-results")).toBeHidden();
});

test("an older answer that comes late does not replace the newer one", async ({ page, api }) => {
  api.hold = firstPage;
  await search(page).fill("tea");
  const first = await api.asked("tea");
  await search(page).fill("teapot");
  const second = await api.asked("teapot");
  await second.answer();
  await expectTexts(page, "result-name", ["Teapot"]);
  await first.answer();
  await settle(page);
  await expectTexts(page, "result-name", ["Teapot"]);
  await expect(page.getByTestId("searching")).toBeHidden();
});

test("an older search that fails late shows no error", async ({ page, api }) => {
  api.hold = firstPage;
  await search(page).fill("tea");
  const first = await api.asked("tea");
  await search(page).fill("teapot");
  await (await api.asked("teapot")).answer();
  await expectTexts(page, "result-name", ["Teapot"]);
  await first.answer([500, { error: "Too slow" }]);
  await settle(page);
  await expect(page.getByTestId("search-error")).toBeHidden();
  await expectTexts(page, "result-name", ["Teapot"]);
});

test("an answer that comes after the field was emptied shows nothing", async ({ page, api }) => {
  api.hold = firstPage;
  await search(page).fill("tea");
  const first = await api.asked("tea");
  await search(page).fill("");
  await expect(page.getByTestId("searching")).toBeHidden();
  await first.answer();
  await settle(page);
  await expect(page.getByTestId("result")).toHaveCount(0);
  await expect(page.getByTestId("no-results")).toBeHidden();
});

test("shows that it is searching until the last search is answered [repaint]", async ({ page, api }) => {
  api.hold = firstPage;
  await search(page).fill("tea");
  const first = await api.asked("tea");
  await expect(page.getByTestId("searching")).toBeVisible();
  await search(page).fill("teapot");
  const second = await api.asked("teapot");
  await first.answer();
  await settle(page);
  await expect(page.getByTestId("searching")).toBeVisible();
  await second.answer();
  await expect(page.getByTestId("searching")).toBeHidden();
  await expectTexts(page, "result-name", ["Teapot"]);
});

for (const [how, reply] of [
  ["with an error", [500, { error: "Broken" }]],
  ["offline", ["offline"]],
]) {
  test(`shows a failed search (${how}) and tries again [repaint]`, async ({ page, api }) => {
    api.hold = firstPage;
    await search(page).fill("black");
    await (await api.asked("black")).answer(reply);
    await expect(page.getByTestId("search-error")).toBeVisible();
    await expect(page.getByTestId("searching")).toBeHidden();
    await expect(page.getByTestId("no-results")).toBeHidden();
    await page.getByTestId("retry").click();
    await (await api.asked("black")).answer();
    await expectTexts(page, "result-name", ["Black tea"]);
    await expect(page.getByTestId("search-error")).toBeHidden();
  });
}

test("adds up the basket [repaint]", async ({ page, api }) => {
  await total(page, "$0.00");
  await find(page, "tea", "Green tea", "Black tea", "Teapot");
  await put(page, 0);
  await put(page, 1);
  await put(page, 0);
  await expectTexts(page, "line-name", ["Green tea", "Black tea"]);
  await expect(line(page, 0, "quantity")).toHaveValue("2");
  await total(page, "$17.00");
  await find(page, "mint", "Mint <b>fresh</b> & co");
  await expectTexts(page, "line-name", ["Green tea", "Black tea"]);
  await line(page, 0, "line-remove").click();
  await expectTexts(page, "line-name", ["Black tea"]);
  await total(page, "$10.00");
});

test("typing a quantity works, also when the field is empty for a moment", async ({ page, api }) => {
  await find(page, "green", "Green tea");
  await put(page, 0);
  const quantity = line(page, 0, "quantity");
  await quantity.click();
  await quantity.press("ControlOrMeta+a");
  await quantity.press("Backspace");
  await expect(page.getByTestId("line")).toHaveCount(1);
  await expect(page.getByTestId("total")).not.toContainText("NaN");
  await page.keyboard.type("12", { delay: 30 });
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveValue("12");
  await total(page, "$42.00");
});

test("updates the stock, and warns in the basket [repaint]", async ({ page, api }) => {
  await find(page, "green", "Green tea");
  await put(page, 0);
  await put(page, 0);
  await expect(page.getByTestId("line-warning")).toBeHidden();
  api.stock = { ...api.stock, p1: 1 };
  await page.clock.fastForward(5_100);
  await expectTexts(page, "result-stock", ["1 in stock"]);
  await expect(page.getByTestId("line-warning")).toBeVisible();
  await line(page, 0, "quantity").fill("1");
  await expect(page.getByTestId("line-warning")).toBeHidden();
  api.stock = { ...api.stock, p1: 0 };
  await page.clock.fastForward(5_100);
  await expect(page.getByTestId("line-warning")).toBeVisible();
});

test("keeps the last stock when an update fails, and asks again", async ({ page, api }) => {
  await find(page, "green", "Green tea");
  for (const reply of [["offline"], [500, "<h1>Down</h1>"]]) {
    api.stockAnswer = () => reply;
    const before = api.stockCalls;
    await page.clock.fastForward(5_100);
    await expect.poll(() => api.stockCalls).toBeGreaterThan(before);
    await settle(page);
    await expectTexts(page, "result-stock", ["12 in stock"]);
  }
  api.stockAnswer = () => [200, { ...api.stock, p1: 5 }];
  await page.clock.fastForward(5_100);
  await expectTexts(page, "result-stock", ["5 in stock"]);
});

test("typing a note goes on while stock and results change", async ({ page, api }) => {
  api.hold = firstPage;
  await search(page).fill("green");
  const answer = await api.asked("green");
  const note = page.getByTestId("note");
  await note.fill("Ring twice");
  await setCaret(note, 4);
  await answer.answer();
  await expectTexts(page, "result-stock", ["12 in stock"]);
  await page.keyboard.type("!");
  api.stock = { ...api.stock, p1: 4 };
  await page.clock.fastForward(5_100);
  await expectTexts(page, "result-stock", ["4 in stock"]);
  await page.keyboard.type("?");
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("Ring!? twice");
  expect(await caret(note)).toEqual([6, 6]);
});

test("changing the middle of the search text keeps the caret there", async ({ page, api }) => {
  await find(page, "geen", ...[]);
  await expect(page.getByTestId("no-results")).toBeVisible();
  await setCaret(search(page), 1);
  await page.keyboard.type("r");
  await expectTexts(page, "result-name", ["Green tea"]);
  await expect(search(page)).toBeFocused();
  expect(await caret(search(page))).toEqual([2, 2]);
});

test("sends the order and empties the form [repaint]", async ({ page, api }) => {
  const send = page.getByTestId("send");
  await expect(send).toBeDisabled();
  await fillOrder(page);
  await expect(send).toBeEnabled();
  await page.getByTestId("email").fill("");
  await expect(send).toBeDisabled();
  await page.getByTestId("email").fill("ada@example.com");
  await send.click();
  await expect(page.getByTestId("order-number")).toContainText("A-1");
  expect(api.orders).toEqual([
    { email: "ada@example.com", note: "Ring twice", lines: [{ id: "p1", quantity: 2 }] },
  ]);
  await expect(page.getByTestId("line")).toHaveCount(0);
  await expect(page.getByTestId("email")).toHaveValue("");
  await expect(page.getByTestId("note")).toHaveValue("");
  await total(page, "$0.00");
  await expect(send).toBeDisabled();
});

test("sends an order only once", async ({ page, api }) => {
  let answer;
  api.orderAnswer = () => new Promise((done) => (answer = () => done([201, { number: "A-9" }])));
  await fillOrder(page);
  const send = page.getByTestId("send");
  await send.dblclick(); // two real clicks: the page can draw in between, as with a user
  await expect(send).toBeDisabled();
  await settle(page);
  expect(api.orders).toHaveLength(1);
  answer();
  await expect(page.getByTestId("order-number")).toContainText("A-9");
});

test("a failed order loses nothing and can be sent again [repaint]", async ({ page, api }) => {
  await fillOrder(page);
  const error = page.getByTestId("order-error");
  const send = page.getByTestId("send");
  api.orderAnswer = () => [409, { error: "Not enough Green tea" }];
  await send.click();
  await expect(error).toContainText("Not enough Green tea");
  for (const reply of [[502, "<h1>Bad gateway</h1>"], ["offline"]]) {
    api.orderAnswer = () => reply;
    await send.click();
    await expect(error).not.toContainText("Not enough");
    await expect(error).toBeVisible();
    await expect(error).not.toBeEmpty();
    await expect(send).toBeEnabled();
  }
  await expect(line(page, 0, "quantity")).toHaveValue("2");
  await expect(page.getByTestId("email")).toHaveValue("ada@example.com");
  await expect(page.getByTestId("note")).toHaveValue("Ring twice");
  api.orderAnswer = () => [201, { number: "A-3" }];
  await send.click();
  await expect(page.getByTestId("order-number")).toContainText("A-3");
  await expect(error).toBeHidden();
});
