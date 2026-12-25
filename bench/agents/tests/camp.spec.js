const { test: base, expect } = require("./helpers.js");
const { answer, button, choice, field, says, saysNot, settle, type } = require("./by-name.js");

const messages = {
  name: "Please enter a name",
  age: "Please enter an age from 6 to 17",
  week: "Please choose a week",
  activity: "Please choose an activity",
  swim: "Sailing is only for children who can swim",
  email: "Please enter an email address",
  phone: "Please enter a phone number",
};
const activities = ["Painting", "Swimming", "Climbing", "Sailing"];

const test = base.extend({
  // The office, in the hands of the test.
  office: async ({ page, site }, use) => {
    const office = { got: [], reply: () => [201, { number: `C-${office.got.length}` }] };
    await page.route("**/api/**", async (route) => {
      office.got.push(route.request().postDataJSON());
      await answer(route, await office.reply());
    });
    await page.goto(site);
    await use(office);
  },
});

const next = (page) => button(page, "Next").click();
const back = (page) => button(page, "Back").click();
const radio = (page, name) => choice(page, "radio", name);
const swim = (page) => choice(page, "checkbox", "Can swim 200 metres");
const step = (page, number) => says(page, `Step ${number} of 4`);

async function child(page, { name = "Ada", age = "12" } = {}) {
  await field(page, "Name").fill(name);
  await field(page, "Age").fill(age);
  await next(page);
  await step(page, 2);
}
async function camp(page, { week = "July 12", activity = "Painting" } = {}) {
  await radio(page, week).check();
  await field(page, "Activity").selectOption({ label: activity });
  if (activity === "Sailing") await swim(page).check();
  await next(page);
  await step(page, 3);
}
async function contact(page, { email = "ada@example.com", phone } = {}) {
  await field(page, "Email address").fill(email);
  if (phone) {
    await radio(page, "By phone").check();
    await field(page, "Phone number").fill(phone);
  }
  await next(page);
  await step(page, 4);
}

/** The activities that can be chosen now, and the one that is chosen. */
const offered = async (page) => {
  const found = await field(page, "Activity").evaluate((select) =>
    [...select.options].filter((o) => !o.disabled && !o.hidden).map((o) => o.text.trim())
  );
  return activities.filter((name) => found.includes(name));
};
const chosen = async (page) => {
  const text = await field(page, "Activity").evaluate((s) => s.selectedOptions[0]?.text.trim());
  return activities.includes(text) ? text : "none";
};

test("leads through the steps and sends all answers [repaint]", async ({ page, office }) => {
  await step(page, 1);
  await child(page, { name: " Ada Lovelace " });
  await camp(page, { activity: "Sailing" });
  await contact(page, { phone: "555 010 234" });
  for (const line of [
    "Name: Ada Lovelace", "Age: 12", "Week: July 12", "Activity: Sailing",
    "Email address: ada@example.com", "Phone number: 555 010 234",
  ]) await says(page, line);
  await button(page, "Send").click();
  await says(page, "C-1");
  expect(office.got).toEqual([
    {
      name: "Ada Lovelace", age: 12, week: "July 12", activity: "Sailing",
      email: "ada@example.com", phone: "555 010 234",
    },
  ]);
});

test("shows only one step at a time", async ({ page, office }) => {
  const parts = [
    field(page, "Name"), field(page, "Activity"), field(page, "Email address"), button(page, "Send"),
  ];
  const only = async (at) => {
    for (const [i, part] of parts.entries()) await expect(part).toBeVisible({ visible: i === at });
  };
  await only(0);
  await child(page);
  await only(1);
  await camp(page);
  await only(2);
  await contact(page);
  await only(3);
  await expect(button(page, "Next")).toBeHidden();
});

test("stays at a step with wrong fields, and goes to the first one", async ({ page, office }) => {
  await saysNot(page, messages.name);
  await saysNot(page, messages.age);
  await next(page);
  await says(page, messages.name);
  await says(page, messages.age);
  await step(page, 1);
  await expect(field(page, "Name")).toBeFocused();
  await field(page, "Name").fill("Ada");
  await next(page);
  await expect(field(page, "Age")).toBeFocused();
  await child(page);
  await saysNot(page, messages.week);
  await saysNot(page, messages.activity);
  await next(page);
  await says(page, messages.week);
  await says(page, messages.activity);
  await step(page, 2);
});

test("takes a name that is not blank and an age from 6 to 17", async ({ page, office }) => {
  await field(page, "Name").fill("   ");
  for (const age of ["5", "18", "7.5", "-7"]) {
    await field(page, "Age").fill(age);
    await next(page);
    await says(page, messages.name);
    await says(page, messages.age);
  }
  await child(page, { age: "17" });
  await back(page);
  await child(page, { age: "6" });
});

test("takes a message away as soon as the field is right [repaint]", async ({ page, office }) => {
  await next(page);
  await says(page, messages.age);
  await type(field(page, "Age"), "1");
  await says(page, messages.age);
  await page.keyboard.type("2");
  await saysNot(page, messages.age);
  await says(page, messages.name);
  await type(field(page, "Name"), "A");
  await saysNot(page, messages.name);
  await step(page, 1);
});

test("Enter in a text field does the same as Next", async ({ page, office }) => {
  await field(page, "Name").press("Enter");
  await says(page, messages.name);
  await field(page, "Name").fill("Ada");
  await field(page, "Age").fill("12");
  await field(page, "Name").press("Enter");
  await step(page, 2);
  await camp(page);
  await field(page, "Email address").fill("ada@example.com");
  await field(page, "Email address").press("Enter");
  await step(page, 4);
  expect(office.got).toEqual([]);
});

test("Back checks nothing and loses nothing", async ({ page, office }) => {
  await child(page);
  await radio(page, "July 19").check();
  await back(page);
  await step(page, 1);
  await expect(field(page, "Name")).toHaveValue("Ada");
  await expect(field(page, "Age")).toHaveValue("12");
  await next(page);
  await expect(radio(page, "July 19")).toBeChecked();
  await camp(page);
  await field(page, "Email address").fill("ada@");
  await back(page);
  await step(page, 2);
  await expect(radio(page, "July 12")).toBeChecked();
  expect(await chosen(page)).toBe("Painting");
  await next(page);
  await expect(field(page, "Email address")).toHaveValue("ada@");
});

test("offers the activities for the age [repaint]", async ({ page, office }) => {
  for (const [age, wanted] of [
    ["9", ["Painting", "Swimming"]],
    ["10", ["Painting", "Swimming", "Climbing"]],
    ["12", activities],
    ["11", ["Painting", "Swimming", "Climbing"]],
  ]) {
    await child(page, { age });
    await expect.poll(() => offered(page), `for age ${age}`).toEqual(wanted);
    expect(await chosen(page)).toBe("none");
    await back(page);
  }
});

test("an activity that is not for the new age is not chosen any more", async ({ page, office }) => {
  await child(page, { age: "10" });
  await camp(page, { activity: "Climbing" });
  await back(page);
  await back(page);
  await child(page, { age: "9" });
  await expect.poll(() => chosen(page)).toBe("none");
  await expect(radio(page, "July 12")).toBeChecked();
  await next(page);
  await says(page, messages.activity);
  await step(page, 2);
});

test("an activity that is for the new age too stays chosen", async ({ page, office }) => {
  await child(page, { age: "12" });
  await camp(page, { activity: "Climbing" });
  await back(page);
  await back(page);
  await type(field(page, "Age"), "10"); // letter by letter: 1 is not an age for climbing
  await next(page);
  await step(page, 2);
  expect(await chosen(page)).toBe("Climbing");
});

test("asks only for Sailing whether the child can swim [repaint]", async ({ page, office }) => {
  const activity = field(page, "Activity");
  await child(page);
  await radio(page, "July 5").check();
  await expect(swim(page)).toBeHidden();
  await activity.selectOption({ label: "Sailing" });
  await expect(swim(page)).not.toBeChecked();
  await next(page);
  await says(page, messages.swim);
  await step(page, 2);
  await activity.selectOption({ label: "Swimming" });
  await expect(swim(page)).toBeHidden();
  await next(page);
  await step(page, 3);
});

test("checks the email address, and the phone number only if it is wanted", async ({ page, office }) => {
  const email = field(page, "Email address");
  const phone = field(page, "Phone number");
  await child(page);
  await camp(page);
  await expect(radio(page, "By email")).toBeChecked();
  await expect(phone).toBeHidden();
  for (const wrong of ["", "ada", "@example.com", "ada@"]) {
    await email.fill(wrong);
    await next(page);
    await says(page, messages.email);
  }
  await email.fill("ada@example.com");
  await radio(page, "By phone").check();
  for (const wrong of ["", "555 010"]) {
    await phone.fill(wrong);
    await next(page);
    await says(page, messages.phone);
  }
  await phone.fill("555 0101");
  await next(page);
  await step(page, 4);
});

test("a phone number that is not wanted any more is kept, but not sent", async ({ page, office }) => {
  await child(page);
  await camp(page);
  await contact(page, { phone: "555 010 234" });
  await says(page, "Phone number: 555 010 234");
  await back(page);
  await radio(page, "By email").check();
  await expect(field(page, "Phone number")).toBeHidden();
  await radio(page, "By phone").check();
  await expect(field(page, "Phone number")).toHaveValue("555 010 234");
  await radio(page, "By email").check();
  await next(page);
  await says(page, "Email address: ada@example.com");
  await saysNot(page, "Phone number");
  await button(page, "Send").click();
  await says(page, "C-1");
  expect(office.got).toEqual([
    { name: "Ada", age: 12, week: "July 12", activity: "Painting", email: "ada@example.com" },
  ]);
});

test("leads from the last step back to each other one [repaint]", async ({ page, office }) => {
  await child(page);
  await camp(page);
  await contact(page);
  await button(page, "Change child").click();
  await step(page, 1);
  await child(page, { name: "Grace" });
  await camp(page, { week: "July 5", activity: "Climbing" });
  await next(page);
  await says(page, "Name: Grace");
  await says(page, "Week: July 5");
  await says(page, "Activity: Climbing");
  await button(page, "Change camp").click();
  await step(page, 2);
  await next(page);
  await next(page);
  await button(page, "Change contact").click();
  await step(page, 3);
  await contact(page, { email: "grace@example.com" });
  await says(page, "Email address: grace@example.com");
});

test("goes to the field that the server names [repaint]", async ({ page, office }) => {
  await child(page);
  await camp(page);
  await contact(page);
  office.reply = () => [409, { error: "This week is full", field: "week" }];
  await button(page, "Send").click();
  await step(page, 2);
  await says(page, "This week is full");
  await expect(radio(page, "July 12")).toBeChecked();
  await radio(page, "July 5").check();
  await saysNot(page, "This week is full");
  await next(page);
  await expect(field(page, "Email address")).toHaveValue("ada@example.com");
  await next(page);
  office.reply = () => [201, { number: "C-8" }];
  await button(page, "Send").click();
  await says(page, "C-8");
  expect(office.got.at(-1)).toMatchObject({ name: "Ada", week: "July 5" });
});

test("says when sending fails, and can send again [repaint]", async ({ page, office }) => {
  const send = button(page, "Send");
  const own = "Could not send. Please try again.";
  await child(page);
  await camp(page);
  await contact(page);
  office.reply = () => [500, { error: "The office is closed" }];
  await send.click();
  await says(page, "The office is closed");
  for (const reply of [[502, "<h1>Bad gateway</h1>"], ["offline"]]) {
    office.reply = () => reply;
    await send.click();
    await saysNot(page, "The office is closed");
    await says(page, own);
    await expect(send).toBeEnabled();
  }
  await says(page, "Name: Ada");
  office.reply = () => [201, { number: "C-5" }];
  await send.click();
  await says(page, "C-5");
  await saysNot(page, own);
});

test("sends the form only once", async ({ page, office }) => {
  let done;
  office.reply = () => new Promise((give) => (done = () => give([201, { number: "C-9" }])));
  await child(page);
  await camp(page);
  await contact(page);
  await button(page, "Send").dblclick(); // two real clicks: the page can draw in between
  await expect(button(page, "Send")).toBeDisabled();
  await settle(page);
  expect(office.got).toHaveLength(1);
  done();
  await says(page, "C-9");
});

test("starts again for another child, with the same contact [repaint]", async ({ page, office }) => {
  await child(page);
  await camp(page, { activity: "Sailing" });
  await contact(page, { phone: "555 010 234" });
  await button(page, "Send").click();
  await says(page, "C-1");
  await expect(button(page, "Send")).toBeHidden();
  await button(page, "Sign up another child").click();
  await step(page, 1);
  await saysNot(page, "C-1");
  await saysNot(page, messages.name);
  await expect(field(page, "Name")).toHaveValue("");
  await expect(field(page, "Age")).toHaveValue("");
  await child(page, { name: "Bob" });
  expect(await chosen(page)).toBe("none");
  await expect(radio(page, "July 12")).not.toBeChecked();
  await saysNot(page, messages.week);
  await field(page, "Activity").selectOption({ label: "Sailing" });
  await expect(swim(page)).not.toBeChecked();
  await camp(page, { activity: "Swimming" });
  await expect(field(page, "Email address")).toHaveValue("ada@example.com");
  await expect(field(page, "Phone number")).toHaveValue("555 010 234");
});
