const {
  test: base, expect, answer, button, caret, field, keys, leave, put, says, saysNot, setCaret, settle, type,
} = require("./person.js");

const messages = {
  name: "Please enter your name",
  account: "Please enter 8 to 12 digits",
  what: "Please say what it was for",
  amount: "Please enter an amount",
  meals: "Meals are at most $40.00",
  miles: "Please enter the miles",
  reason: "Please give a reason",
};

const test = base.extend({
  // The office of the club, in the hands of the test.
  office: async ({ page, site }, use) => {
    const office = { got: [], reply: () => [201, { number: `E-${office.got.length}` }] };
    await page.route("**/api/**", async (route) => {
      office.got.push(route.request().postDataJSON());
      await answer(route, await office.reply());
    });
    await page.goto(site);
    await use(office);
  },
});

const rows = (page) =>
  page.getByRole("list", { name: "Expenses", exact: true }).getByRole("listitem");
const row = (page, at) => rows(page).nth(at);
const kind = (page, at, name) => field(row(page, at), "Kind").selectOption({ label: name });
const kindOf = (page, at) => field(row(page, at), "Kind").evaluate((s) => s.selectedOptions[0]?.text.trim());

/** Fills one expense, and adds it before if it is not there yet. */
async function expense(page, at, { of = "Train", what = "Ticket", amount, miles }) {
  if ((await rows(page).count()) === at) await button(page, "Add an expense").click();
  await expect(rows(page)).toHaveCount(at + 1);
  await kind(page, at, of);
  await field(row(page, at), "What for").fill(what);
  if (amount) await field(row(page, at), "Amount").fill(amount);
  if (miles) await field(row(page, at), "Miles").fill(miles);
  await leave(page);
}
async function person(page) {
  await field(page, "Your name").fill("Ada Lovelace");
  await field(page, "Account number").fill("12345678");
  await leave(page);
}
const send = (page) => button(page, "Send").click();

test.describe.configure({ timeout: 45_000 }); // a person needs longer than a script

test("sends the claim, and is ready for the next one [repaint]", async ({ page, office }) => {
  await field(page, "Your name").fill(" Ada Lovelace ");
  await field(page, "Account number").fill("12345678");
  await expense(page, 0, { of: "Meals", what: "Lunch", amount: "12.50" });
  await expense(page, 1, { what: " Train to the lake ", amount: "7" });
  await send(page);
  await says(page, "Claim E-1 was sent");
  expect(office.got).toEqual([
    {
      name: "Ada Lovelace", account: "12345678",
      expenses: [
        { kind: "Meals", for: "Lunch", amount: 1250 },
        { kind: "Train", for: "Train to the lake", amount: 700 },
      ],
    },
  ]);
  await expect(field(page, "Account number")).toHaveValue("12345678");
  await expect(field(page, "Your name")).toHaveValue(/Ada Lovelace/);
  await expect(rows(page)).toHaveCount(1);
  await expect(field(row(page, 0), "What for")).toHaveValue("");
  await expect(field(row(page, 0), "Amount")).toHaveValue("");
  expect(await kindOf(page, 0)).toBe("Train");
  await says(page, "Total: $0.00");
  await saysNot(page, messages.what);
  await saysNot(page, messages.amount);
});

test("adds up while someone types [repaint]", async ({ page, office }) => {
  await says(page, "Total: $0.00");
  await expense(page, 0, { amount: "0.10" });
  await expense(page, 1, { amount: "0.20" });
  await says(page, "Total: $0.30");
  const second = field(row(page, 1), "Amount");
  await second.click();
  await second.press("End");
  for (const _ of "0.20") await second.press("Backspace");
  await keys(page, "4");
  await says(page, "Total: $4.10");
  await keys(page, "5");
  await says(page, "Total: $45.10");
  await expect(second).toBeFocused();
  await keys(page, ".125"); // three digits after the point
  await says(page, "Total: $0.10");
});

test("a car has miles instead of an amount [repaint]", async ({ page, office }) => {
  const first = row(page, 0);
  await expect(field(first, "Miles")).toBeHidden();
  await kind(page, 0, "Car");
  await expect(field(first, "Amount")).toBeHidden();
  await type(field(first, "Miles"), "20");
  await says(first, "$12.00");
  await says(page, "Total: $12.00");
  await keys(page, "0");
  await says(first, "$120.00");
  await says(page, "Total: $120.00");
  await person(page);
  await field(first, "What for").fill("Trip");
  await send(page);
  await says(page, "Claim E-1 was sent");
  expect(office.got[0].expenses).toEqual([{ kind: "Car", for: "Trip", miles: 200 }]);
});

test("removes the right expense, but not the only one", async ({ page, office }) => {
  await expect(button(row(page, 0), "Remove")).toBeDisabled();
  await expense(page, 0, { what: "Ticket", amount: "1" });
  await expense(page, 1, { of: "Material", what: "Paint", amount: "20" });
  await expense(page, 2, { what: "Ticket", amount: "300" });
  await says(page, "Total: $321.00");
  await button(row(page, 1), "Remove").click();
  await says(page, "Total: $301.00");
  await expect(field(row(page, 1), "Amount")).toHaveValue("300");
  await button(row(page, 0), "Remove").click();
  await says(page, "Total: $300.00");
  await expect(rows(page)).toHaveCount(1);
  await expect(field(row(page, 0), "Amount")).toHaveValue("300");
  await expect(button(row(page, 0), "Remove")).toBeDisabled();
});

test("shows a message when a wrong field is left, not before [repaint]", async ({ page, office }) => {
  const account = field(page, "Account number");
  await type(account, "1234");
  await settle(page);
  await saysNot(page, messages.account);
  await leave(page);
  await says(page, messages.account);
  await saysNot(page, messages.name);
  await account.click();
  await account.press("End");
  await keys(page, "567");
  await says(page, messages.account);
  await keys(page, "8");
  await saysNot(page, messages.account);
  await field(page, "Your name").click();
  await leave(page);
  await says(page, messages.name);
});

test("says at which expense something is wrong", async ({ page, office }) => {
  await expense(page, 0, { amount: "5" });
  await expense(page, 1, { what: "  ", amount: "5" });
  await says(row(page, 1), messages.what);
  await saysNot(row(page, 0), messages.what);
  await saysNot(row(page, 1), messages.amount);
  await field(row(page, 0), "Amount").fill("0");
  await leave(page);
  await says(row(page, 0), messages.amount);
  await saysNot(row(page, 1), messages.amount);
});

test("takes the account numbers and amounts that are right, and no others", async ({ page, office }) => {
  const account = field(page, "Account number");
  const amount = field(row(page, 0), "Amount");
  for (const [target, message, right, wrong] of [
    [account, messages.account, ["12345678", "123456789012"], ["1234567", "1234567890123", "1234567a"]],
    [amount, messages.amount, ["12", "12.5", "12.50"], ["", "0", "-3", "1.234", "ten"]],
  ]) {
    for (const [i, bad] of wrong.entries()) {
      await put(target, bad);
      await leave(page);
      await says(page, message);
      await put(target, right[i % right.length]);
      await leave(page);
      await saysNot(page, message);
    }
  }
});

test("has a limit for meals only [repaint]", async ({ page, office }) => {
  const first = row(page, 0);
  await expense(page, 0, { of: "Meals", what: "Dinner", amount: "40.01" });
  await says(first, messages.meals);
  await kind(page, 0, "Material");
  await saysNot(first, messages.meals);
  await says(page, "Total: $40.01");
  await kind(page, 0, "Meals");
  await field(first, "Amount").fill("40");
  await leave(page);
  await saysNot(first, messages.meals);
  await says(page, "Total: $40.00");
});

test("asks for a reason only above $500 [repaint]", async ({ page, office }) => {
  const reason = field(page, "Reason");
  await person(page);
  await expense(page, 0, { of: "Material", what: "Chairs", amount: "500" });
  await expect(reason).toBeHidden();
  await field(row(page, 0), "Amount").fill("500.01");
  await leave(page);
  await expect(reason).toBeVisible();
  await saysNot(page, messages.reason);
  await send(page);
  await says(page, messages.reason);
  expect(office.got).toHaveLength(0);
  await reason.fill("The old ones broke");
  await leave(page);
  await saysNot(page, messages.reason);
  await send(page);
  await says(page, "Claim E-1 was sent");
  expect(office.got[0]).toMatchObject({ reason: "The old ones broke" });
});

test("sends nothing that is not on the page any more", async ({ page, office }) => {
  await person(page);
  await expense(page, 0, { of: "Material", what: "Chairs", amount: "600" });
  await field(page, "Reason").fill("The old ones broke");
  await kind(page, 0, "Car");
  await expect(field(page, "Reason")).toBeHidden();
  await field(row(page, 0), "Miles").fill("10");
  await leave(page);
  await send(page);
  await says(page, "Claim E-1 was sent");
  expect(office.got).toEqual([
    {
      name: "Ada Lovelace", account: "12345678",
      expenses: [{ kind: "Car", for: "Chairs", miles: 10 }],
    },
  ]);
});

test("Send shows all that is wrong, and goes to the first field", async ({ page, office }) => {
  await field(page, "Your name").fill("Ada");
  await button(page, "Add an expense").click();
  await kind(page, 1, "Car");
  await send(page);
  await says(page, messages.account);
  await saysNot(page, messages.name);
  await says(row(page, 0), messages.what);
  await says(row(page, 0), messages.amount);
  await says(row(page, 1), messages.what);
  await says(row(page, 1), messages.miles);
  await expect(field(page, "Account number")).toBeFocused();
  await field(page, "Account number").fill("12345678");
  await leave(page);
  await send(page);
  await expect(field(row(page, 0), "What for")).toBeFocused();
  expect(office.got).toEqual([]);
});

test("shows what the server says at each field [repaint]", async ({ page, office }) => {
  await person(page);
  await expense(page, 0, { amount: "5" });
  await expense(page, 1, { amount: "6" });
  office.reply = () => [
    422,
    {
      errors: [
        { field: "account", text: "This account is closed" },
        { field: "amount", expense: 1, text: "There is no receipt" },
      ],
    },
  ];
  await send(page);
  await says(page, "This account is closed");
  await says(row(page, 1), "There is no receipt");
  await saysNot(row(page, 0), "There is no receipt");
  await type(field(page, "Account number"), "87654321");
  await leave(page);
  await saysNot(page, "This account is closed");
  await says(row(page, 1), "There is no receipt");
  await field(row(page, 1), "Amount").fill("4");
  await leave(page);
  await saysNot(page, "There is no receipt");
  office.reply = () => [201, { number: "E-8" }];
  await send(page);
  await says(page, "Claim E-8 was sent");
  expect(office.got.at(-1)).toMatchObject({ account: "87654321", expenses: [{ amount: 500 }, { amount: 400 }] });
});

test("a message of the server stays with its expense", async ({ page, office }) => {
  await person(page);
  for (const at of [0, 1, 2]) await expense(page, at, { what: `Ticket ${at + 1}`, amount: "5" });
  office.reply = () => [422, { errors: [{ field: "for", expense: 1, text: "Who was there?" }] }];
  await send(page);
  await says(row(page, 1), "Who was there?");
  await button(row(page, 0), "Remove").click();
  await expect(rows(page)).toHaveCount(2);
  await expect(field(row(page, 0), "What for")).toHaveValue("Ticket 2");
  await says(row(page, 0), "Who was there?");
  await saysNot(row(page, 1), "Who was there?");
});

test("says when sending fails, and can send again [repaint]", async ({ page, office }) => {
  const own = "The claim could not be sent";
  await person(page);
  await expense(page, 0, { amount: "5" });
  office.reply = () => [500, { error: "The office is closed" }];
  await send(page);
  await says(page, "The office is closed");
  for (const reply of [[502, "<h1>Bad gateway</h1>"], ["offline"]]) {
    office.reply = () => reply;
    await send(page);
    await saysNot(page, "The office is closed");
    await says(page, own);
    await expect(button(page, "Send")).toBeEnabled();
  }
  await expect(field(row(page, 0), "Amount")).toHaveValue("5");
  office.reply = () => [201, { number: "E-5" }];
  await send(page);
  await says(page, "Claim E-5 was sent");
  await saysNot(page, own);
});

test("sends the claim only once", async ({ page, office }) => {
  let done;
  office.reply = () => new Promise((give) => (done = () => give([201, { number: "E-9" }])));
  await person(page);
  await expense(page, 0, { amount: "5" });
  await button(page, "Send").dblclick({ delay: 60 }); // two clicks: the page can draw in between
  await expect(page.getByRole("button", { name: /^Send/ })).toBeDisabled(); // also "Sending…"
  await settle(page);
  expect(office.got).toHaveLength(1);
  done();
  await says(page, "Claim E-9 was sent");
  await expect(button(page, "Send")).toBeEnabled();
});

test("typing goes on while the page changes around it", async ({ page, office }) => {
  await expense(page, 0, { of: "Material", what: "Paint", amount: "499" });
  await expense(page, 1, { of: "Material", what: "Cars", amount: "1" });
  const what = field(row(page, 1), "What for");
  await setCaret(what, 1);
  await keys(page, "h");
  await expect(what).toHaveValue("Chars");
  expect(await caret(what)).toEqual([2, 2]);
  const amount = field(row(page, 1), "Amount");
  await amount.click();
  await amount.press("Home");
  await keys(page, "2"); // now there is a field for the reason too
  await expect(field(page, "Reason")).toBeVisible();
  await keys(page, "3");
  await expect(amount).toBeFocused();
  await expect(amount).toHaveValue("231");
  await says(page, "Total: $730.00");
});
