const { test: base, expect, setCaret, caret } = require("./helpers.js");
const { button, field, says, saysNot, settle } = require("./by-name.js");
const { RepairsApi } = require("./repairs-api.js");

const failure = "The list could not be loaded";

const test = base.extend({
  api: async ({ page, site }, use) => {
    await page.clock.install();
    await use(new RepairsApi(page, site)); // the tests call start(), when the server is ready
  },
});

const list = (page) => page.getByRole("list", { name: "Requests", exact: true });
const row = (page, title) =>
  list(page).getByRole("listitem").filter({ hasText: new RegExp(`${title}(?!\\d)`) });
/** "Repair 25" to "Repair 16" is range(25, 16). */
const range = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => `Repair ${from - i}`);
const expectList = (page, wanted) =>
  expect
    .poll(async () =>
      (await list(page).getByRole("listitem").allTextContents()).map((t) => /Repair \d+/.exec(t)?.[0])
    )
    .toEqual(wanted);
/** Opens the page and waits for the first 10 open requests. */
async function open(page, api) {
  await api.start();
  await expectList(page, range(25, 16));
}
const show = (page, name) => field(page, "Show").selectOption({ label: name });

/** The page has waited this long for its next try. */
async function wait(page, ms) {
  await settle(page); // the page has to see the failure first
  await page.clock.runFor(ms + 100);
}
/** Lets all three tries fail. */
async function failThreeTimes(page, api, reply, ...which) {
  for (const pause of [1_000, 3_000, 0]) {
    await (await api.asked(...which)).answer(reply);
    if (pause) await wait(page, pause);
  }
}

test("loads the open requests, the newest first [repaint]", async ({ page, api }) => {
  api.hold = () => true;
  await api.start();
  const first = await api.asked("open");
  await says(page, "Loading");
  await saysNot(page, "No requests");
  await first.answer();
  await expectList(page, range(25, 16));
  await saysNot(page, "Loading");
  await says(page, "23 open");
  await says(row(page, "Repair 25"), "Flat 101");
  await says(row(page, "Repair 16"), "Flat 110");
  await expect(button(row(page, "Repair 25"), "Done")).toBeEnabled();
});

test("loads more below, until there are no more", async ({ page, api }) => {
  await open(page, api);
  await button(page, "Load more").click();
  await expectList(page, range(25, 6));
  await button(page, "Load more").click();
  await expectList(page, range(25, 3));
  await expect(button(page, "Load more")).toBeHidden();
  await saysNot(page, "Loading");
});

test("keeps the list while more are loading, and asks once", async ({ page, api }) => {
  await open(page, api);
  api.hold = () => true;
  await button(page, "Load more").dblclick(); // two real clicks: the page can draw in between
  const more = await api.asked("open", "r16");
  await says(page, "Loading");
  await expect(button(page, "Load more")).toBeDisabled();
  await expectList(page, range(25, 16));
  await settle(page);
  expect(api.lists).toHaveLength(2);
  await more.answer();
  await expectList(page, range(25, 6));
});

test("says when there are no requests", async ({ page, api }) => {
  api.requests = [];
  await api.start();
  await says(page, "No requests");
  await says(page, "0 open");
  await expect(button(page, "Load more")).toBeHidden();
});

test("tries again by itself, twice", async ({ page, api }) => {
  api.hold = () => true;
  await api.start();
  await (await api.asked("open")).answer(["offline"]);
  await settle(page);
  await says(page, "Loading");
  await saysNot(page, failure);
  await page.clock.runFor(1_100);
  await (await api.asked("open")).answer([503, { error: "Busy" }]);
  await settle(page);
  expect(api.lists).toHaveLength(2);
  await says(page, "Loading");
  await saysNot(page, failure);
  await page.clock.runFor(3_100);
  await (await api.asked("open")).answer();
  await expectList(page, range(25, 16));
  await saysNot(page, "Loading");
});

for (const [how, reply] of [
  ["with an error", [500, "<h1>Down</h1>"]],
  ["offline", ["offline"]],
]) {
  test(`says that loading failed (${how}), and starts again [repaint]`, async ({ page, api }) => {
    api.hold = () => true;
    await api.start();
    await failThreeTimes(page, api, reply, "open");
    await says(page, failure);
    await saysNot(page, "Loading");
    await saysNot(page, "No requests");
    await page.clock.runFor(20_000);
    expect(api.lists).toHaveLength(3);
    await button(page, "Try again").click();
    await says(page, "Loading");
    await saysNot(page, failure);
    await (await api.asked("open")).answer(reply);
    await wait(page, 1_000);
    await (await api.asked("open")).answer();
    await expectList(page, range(25, 16));
    await saysNot(page, failure);
    await expect(button(page, "Try again")).toBeHidden();
  });
}

test("keeps the list when loading more fails, and goes on there", async ({ page, api }) => {
  await open(page, api);
  api.hold = () => true;
  await button(page, "Load more").click();
  await failThreeTimes(page, api, [500, { error: "Broken" }], "open", "r16");
  await says(page, failure);
  await expectList(page, range(25, 16));
  await expect(button(page, "Load more")).toBeHidden();
  await button(page, "Try again").click();
  await (await api.asked("open", "r16")).answer();
  await expectList(page, range(25, 6));
  await saysNot(page, failure);
  await expect(button(page, "Load more")).toBeEnabled();
});

test("loads the list that was chosen, from its beginning [repaint]", async ({ page, api }) => {
  await open(page, api);
  await button(page, "Load more").click();
  await expectList(page, range(25, 6));
  api.hold = () => true;
  await show(page, "Done");
  const done = await api.asked("done");
  await expect(list(page).getByRole("listitem")).toHaveCount(0);
  await says(page, "Loading");
  await done.answer();
  await expectList(page, range(2, 1));
  await expect(button(row(page, "Repair 2"), "Open again")).toBeEnabled();
  await expect(button(page, "Load more")).toBeHidden();
  api.hold = () => false;
  await show(page, "All");
  await expectList(page, range(25, 16));
  await button(page, "Load more").click();
  await button(page, "Load more").click();
  await expectList(page, range(25, 1));
});

test("an answer for an earlier choice changes nothing", async ({ page, api }) => {
  api.hold = () => true;
  await api.start();
  const open = await api.asked("open");
  await show(page, "Done");
  const done = await api.asked("done");
  await open.answer();
  await settle(page);
  await expect(list(page).getByRole("listitem")).toHaveCount(0);
  await says(page, "Loading");
  await done.answer();
  await expectList(page, range(2, 1));
});

test("a failure for an earlier choice changes nothing", async ({ page, api }) => {
  api.hold = () => true;
  await api.start();
  await (await api.asked("open")).answer(["offline"]);
  await wait(page, 1_000);
  await (await api.asked("open")).answer(["offline"]);
  await settle(page);
  await show(page, "Done"); // while the page waits for its third try
  await (await api.asked("done")).answer();
  await expectList(page, range(2, 1));
  api.hold = () => false;
  api.listReply = ({ show }) => (show === "open" ? ["offline"] : null);
  await page.clock.runFor(10_000);
  await settle(page);
  await expectList(page, range(2, 1));
  await saysNot(page, failure);
  await saysNot(page, "Loading");
});

test("a click on Done counts at once, and only once [repaint]", async ({ page, api }) => {
  await open(page, api);
  api.holdChange = () => true;
  const request = row(page, "Repair 24");
  await button(request, "Done").dblclick();
  await expect(button(request, "Open again")).toBeDisabled();
  await expect(button(request, "Done")).toBeHidden();
  await says(page, "22 open");
  await expectList(page, range(25, 16));
  await (await api.changed("r24")).answer();
  await expect(button(request, "Open again")).toBeEnabled();
  expect(api.changes.map(({ id, body }) => ({ id, body }))).toEqual([{ id: "r24", body: { done: true } }]);
  await button(request, "Open again").click();
  await expect(button(request, "Done")).toBeDisabled();
  await says(page, "23 open");
  await (await api.changed("r24")).answer();
  await expect(button(request, "Done")).toBeEnabled();
  expect(api.changes.at(-1).body).toEqual({ done: false });
});

test("takes a refused change back, and says why [repaint]", async ({ page, api }) => {
  await open(page, api);
  api.holdChange = () => true;
  const request = row(page, "Repair 24");
  const done = button(request, "Done");
  await done.click();
  await says(page, "22 open");
  await (await api.changed("r24")).answer([409, { error: "The plumber is still there" }]);
  await expect(done).toBeEnabled();
  await says(request, "The plumber is still there");
  await saysNot(row(page, "Repair 23"), "The plumber");
  await says(page, "23 open");
  await done.click();
  await saysNot(request, "The plumber");
  await (await api.changed("r24")).answer(["offline"]);
  await expect(done).toBeEnabled();
  await says(request, "Could not be saved");
  await page.clock.runFor(10_000);
  await settle(page);
  expect(api.changes).toHaveLength(2);
});

test("changes several requests at the same time", async ({ page, api }) => {
  await open(page, api);
  api.holdChange = () => true;
  await button(row(page, "Repair 25"), "Done").click();
  await button(row(page, "Repair 24"), "Done").click();
  await button(row(page, "Repair 23"), "Done").click();
  await says(page, "20 open");
  await (await api.changed("r24")).answer();
  await (await api.changed("r25")).answer([500, { error: "Broken" }]);
  await expect(button(row(page, "Repair 25"), "Done")).toBeEnabled();
  await expect(button(row(page, "Repair 24"), "Open again")).toBeEnabled();
  await expect(button(row(page, "Repair 23"), "Open again")).toBeDisabled();
  await says(page, "21 open");
  await (await api.changed("r23")).answer();
  await expect(button(row(page, "Repair 23"), "Open again")).toBeEnabled();
  await says(row(page, "Repair 25"), "Broken");
  await says(page, "21 open");
});

test("a change that is being saved stays when more requests arrive", async ({ page, api }) => {
  await open(page, api);
  api.hold = () => true;
  api.holdChange = () => true;
  await button(page, "Load more").click();
  const more = await api.asked("open", "r16");
  await button(row(page, "Repair 24"), "Done").click();
  const change = await api.changed("r24");
  await more.answer();
  await expectList(page, range(25, 6));
  await expect(button(row(page, "Repair 24"), "Open again")).toBeDisabled();
  await change.answer();
  await expect(button(row(page, "Repair 24"), "Open again")).toBeEnabled();
  await expectList(page, range(25, 6));
});

test("saves a note with Enter and when leaving the field, if it is new", async ({ page, api }) => {
  api.requests[1].note = "Ask";
  await open(page, api);
  const note = field(row(page, "Repair 24"), "Note");
  const bodies = () => api.changes.map(({ id, body }) => ({ id, body }));
  await expect(note).toHaveValue("Ask");
  await note.click();
  await field(row(page, "Repair 23"), "Note").click();
  await note.press("Enter");
  await settle(page);
  expect(bodies()).toEqual([]);
  await note.fill("Ask Ada");
  await note.press("Enter");
  await expect.poll(bodies).toEqual([{ id: "r24", body: { note: "Ask Ada" } }]);
  await settle(page);
  await note.press("Tab");
  await settle(page);
  expect(bodies()).toHaveLength(1);
  await note.fill("Ask Bob");
  await note.press("Tab");
  await expect.poll(bodies).toHaveLength(2);
  expect(bodies()[1]).toEqual({ id: "r24", body: { note: "Ask Bob" } });
  await expect(note).toHaveValue("Ask Bob");
});

test("a note that could not be saved stays, and can be saved again [repaint]", async ({ page, api }) => {
  await open(page, api);
  const request = row(page, "Repair 24");
  const note = field(request, "Note");
  api.changeReply = () => [502, "<h1>Bad gateway</h1>"];
  await note.fill("Ask Ada");
  await note.press("Enter");
  await says(request, "Could not be saved");
  await expect(note).toHaveValue("Ask Ada");
  api.changeReply = () => null;
  await note.press("Enter");
  await saysNot(request, "Could not be saved");
  await expect.poll(() => api.requests[1].note).toBe("Ask Ada");
  expect(api.changes.map(({ body }) => body)).toEqual([{ note: "Ask Ada" }, { note: "Ask Ada" }]);
});

test("typing a note goes on while requests arrive and change", async ({ page, api }) => {
  await open(page, api);
  api.hold = () => true;
  api.holdChange = () => true;
  const request = row(page, "Repair 24");
  const note = field(request, "Note");
  await button(page, "Load more").click();
  await button(request, "Done").click();
  await note.fill("Ak Ada");
  await setCaret(note, 1);
  await page.keyboard.type("s");
  await (await api.changed("r24")).answer();
  await expect(button(request, "Open again")).toBeEnabled();
  await page.keyboard.type("!");
  await (await api.asked("open", "r16")).answer();
  await expectList(page, range(25, 6));
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("As!k Ada");
  expect(await caret(note)).toEqual([3, 3]);
});

test("a refused Done does not take back a note that was saved meanwhile", async ({ page, api }) => {
  await open(page, api);
  api.holdChange = ({ body }) => "done" in body;
  const request = row(page, "Repair 24");
  const note = field(request, "Note");
  await button(request, "Done").click();
  const done = await api.changed("r24");
  await note.fill("Ask Ada");
  await note.press("Enter");
  await expect.poll(() => api.requests[1].note).toBe("Ask Ada");
  await settle(page);
  await done.answer([500, { error: "Broken" }]);
  await expect(button(request, "Done")).toBeEnabled();
  await expect(note).toHaveValue("Ask Ada");
});
