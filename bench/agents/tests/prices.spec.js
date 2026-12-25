const { selectors } = require("playwright/test");
const { test, expect, button, choose, field, keys, leave, put, says, saysNot, settle, type, visibleText } = require("./person.js");

// What is right for the parts in tasks/prices/files/data/parts.ts
const list = (page) => page.getByRole("list", { name: "Parts", exact: true });
/** The parts, but not an item that only says that there is none. */
const items = (page) => list(page).getByRole("listitem").filter({ hasText: "pack of" });
/** A list may have only those items in the page that are on the screen. */
const row = (page, name) =>
  list(page).getByRole("listitem").filter({ hasText: new RegExp(`${name.replace(/[,. ]+/g, "[,.\\s]+")}(?!\\d)`) });
const price = (page, name) => field(row(page, name), "Price");
/** How many parts a person sees that show this text. A row may well keep a text that it hides. */
const showing = (page, text = "") =>
  items(page).evaluateAll(
    (all, [source, text]) => {
      const visibleText = new Function(`return ${source}`)();
      return all.filter((el) => el.checkVisibility() && visibleText(el).includes(text)).length;
    },
    [visibleText.toString(), text]
  );
const expectShowing = (page, number, text) =>
  expect.poll(() => showing(page, text), `${number} parts show "${text ?? ""}"`).toBe(number);

// The fields and buttons above the list. getByLabel() and getByRole() need seconds for them if all
// 4800 parts are in the page, and that is not the fault of the page. This looks only outside of the parts.
selectors.register("tool", () => ({
  query(root, name) {
    return this.queryAll(root, name)[0] ?? null;
  },
  queryAll(root, selector) {
    const [, tags, name] = /^(\S+) (.*)$/.exec(selector);
    const found = [];
    const text = (nodes) => [...nodes].map((node) => node?.textContent ?? "").join(" ");
    const nameOf = (el) =>
      text((el.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => el.getRootNode().getElementById(id))).trim() ||
      el.getAttribute("aria-label") || text(el.labels ?? []).trim() || el.textContent.trim() || el.title || el.placeholder || "";
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (!el.matches(tags) || el.closest("li, [role=listitem]")?.textContent.includes("pack of")) continue;
        const own = nameOf(el).replace(/\s+/g, " ").trim();
        if (tags.startsWith("button") ? own === name : own.startsWith(name)) found.push(el);
      }
    };
    walk(root);
    return found;
  },
}));
const above = (page, name) => page.locator(`tool=input,select ${name}`);
const press = (page, name) => page.locator(`tool=button,[role=button] ${name}`).click();
const search = (page) => above(page, "Search");

/** The list has so many parts, and begins with these. */
async function expectParts(page, found, ...first) {
  await says(page, `Found: ${found}`);
  for (const [i, name] of first.entries()) await expect(items(page).nth(i)).toContainText(name);
}

const isOnScreen = (target) =>
  target
    .evaluate(
      (el) => new Promise((done) => new IntersectionObserver(([{ isIntersecting }]) => done(isIntersecting)).observe(el)),
      null,
      { timeout: 500 }
    )
    .catch(() => false); // it is not in the page any more

/** Half of what is visible of the list: with such a step, no part is jumped over. */
const halfOfList = (page) =>
  items(page).first().evaluate((el) => {
    while ((el = el.assignedSlot ?? el.parentElement ?? el.getRootNode().host))
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight)
        return Math.min(el.clientHeight, innerHeight) / 2;
    return innerHeight / 2;
  });

/** Turns the wheel over the list until this part is on the screen. */
async function scrollTo(page, name, step) {
  step ??= await halfOfList(page);
  await items(page).first().hover();
  for (let i = 0; i < 150; i++) {
    if ((await row(page, name).count()) && (await isOnScreen(row(page, name)))) return;
    await page.mouse.wheel(0, step);
  }
  throw new Error(`${name} did not come onto the screen`);
}

async function setPrice(page, name, text) {
  await price(page, name).click();
  await price(page, name).fill(text);
  await price(page, name).press("Enter");
}

test.describe.configure({ timeout: 45_000 }); // a person needs longer than a script

test.beforeEach(({ page, site }) => page.goto(site));

test("shows all parts, down to the last one [repaint]", async ({ page }) => {
  await expectParts(page, 4800, "Wood screw, steel, 3 mm, pack of 1", "Wood screw, steel, 3 mm, pack of 5");
  await says(page, "Changed: 0");
  await says(items(page).first(), "Screws");
  await expect(price(page, "Wood screw, steel, 3 mm, pack of 5")).toHaveValue("2.00");
  await scrollTo(page, "Box hinge, white, 25 mm, pack of 500", 20_000);
  await says(row(page, "Box hinge, white, 25 mm, pack of 500"), "Hinges");
  await expect(price(page, "Box hinge, white, 25 mm, pack of 500")).toHaveValue("12.35");
});

test("finds parts with all words of the search [repaint]", async ({ page }) => {
  await search(page).fill("brass wood");
  await expectParts(page, 100, "Wood screw, brass, 3 mm, pack of 1", "Wood screw, brass, 3 mm, pack of 5");
  await search(page).fill("COPPER box 12 200");
  await expectParts(page, 1, "Box hinge, copper, 12 mm, pack of 200");
  await expectShowing(page, 1);
  await search(page).fill("zebra");
  await says(page, "Found: 0");
  await expectShowing(page, 0);
  await search(page).fill("  ");
  await expectParts(page, 4800, "Wood screw, steel, 3 mm, pack of 1");
});

test("combines the search with a group [repaint]", async ({ page }) => {
  await above(page, "Group").selectOption({ label: "Nuts" });
  await expectParts(page, 1200, "Hex nut, steel, 3 mm, pack of 1");
  await search(page).fill("nylon 16");
  await expectParts(page, 20, "Hex nut, nylon, 16 mm, pack of 1");
  await above(page, "Group").selectOption({ label: "Hinges" });
  await expectParts(page, 20, "Door hinge, nylon, 16 mm, pack of 1");
  await above(page, "Group").selectOption({ label: "All" });
  await says(page, "Found: 80");
});

test("follows while the owner types, who does not have to wait", async ({ page }) => {
  await search(page).click();
  const start = Date.now();
  await keys(page, "ceil");
  await says(page, "Found: 600");
  await keys(page, "ing black 20");
  await says(page, "Found: 28");
  expect(Date.now() - start, "time for 16 keys").toBeLessThan(12_000);
  await expect(search(page)).toBeFocused();
  await expect(search(page)).toHaveValue("ceiling black 20");
  await expectParts(page, 28, "Ceiling hook, black, 3 mm, pack of 20");
});

test("starts at the top again after another search", async ({ page }) => {
  await scrollTo(page, "Wood screw, steel, 12 mm, pack of 1");
  await search(page).fill("screw");
  await says(page, "Found: 1200");
  await expect(row(page, "Wood screw, steel, 3 mm, pack of 1")).toBeInViewport();
  await scrollTo(page, "Wood screw, steel, 12 mm, pack of 1");
  await above(page, "Group").selectOption({ label: "Nuts" });
  await search(page).fill("");
  await expect(row(page, "Hex nut, steel, 3 mm, pack of 1")).toBeInViewport();
});

test("changes a price with Enter, not while typing [repaint]", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await type(price(page, name), "2.7");
  await settle(page);
  await says(page, "Changed: 0");
  await saysNot(row(page, name), "was");
  await keys(page, "5");
  await page.keyboard.press("Enter");
  await says(page, "Changed: 1");
  await says(row(page, name), "was $2.00");
  await expect(price(page, name)).toHaveValue("2.75");
  await expectShowing(page, 1, "was");
});

test("changes a price when the field is left [repaint]", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 10";
  await type(price(page, name), "4.10");
  await leave(page);
  await says(row(page, name), "was $3.00");
  await says(page, "Changed: 1");
  await type(price(page, name), "3.00");
  await leave(page);
  await saysNot(row(page, name), "was");
  await says(page, "Changed: 0");
  await expect(button(row(page, name), "Reset")).toBeHidden();
});

test("a price that is not a number above 0 is not taken", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  for (const [i, wrong] of ["cheap", "", "0", "-1"].entries()) {
    await put(price(page, name), wrong);
    if (i % 2) await price(page, name).press("Enter");
    else await leave(page);
    await expect(price(page, name)).toHaveValue("2.00");
  }
  await says(page, "Changed: 0");
  await setPrice(page, name, "2.50");
  await put(price(page, name), "x");
  await leave(page);
  await expect(price(page, name)).toHaveValue("2.50");
  await says(row(page, name), "was $2.00");
});

test("resets one price [repaint]", async ({ page }) => {
  const [one, two] = ["Wood screw, steel, 3 mm, pack of 1", "Wood screw, steel, 3 mm, pack of 10"];
  await setPrice(page, one, "1.50");
  await setPrice(page, two, "3.50");
  await says(page, "Changed: 2");
  await button(row(page, one), "Reset").click();
  await expect(price(page, one)).toHaveValue("1.00");
  await saysNot(row(page, one), "was");
  await expect(price(page, two)).toHaveValue("3.50");
  await says(page, "Changed: 1");
});

test("changes all prices that are found, by percent [repaint]", async ({ page }) => {
  await search(page).fill("hex nylon 16");
  await expectParts(page, 10, "Hex nut, nylon, 16 mm, pack of 1");
  await above(page, "Percent").fill("20");
  await press(page, "Change prices");
  await says(page, "Changed: 10");
  await expect(price(page, "Hex nut, nylon, 16 mm, pack of 1")).toHaveValue("2.46");
  await expect(price(page, "Hex nut, nylon, 16 mm, pack of 5")).toHaveValue("3.66");
  await says(row(page, "Hex nut, nylon, 16 mm, pack of 5"), "was $3.05");
  await search(page).fill("hex nylon");
  await expect(price(page, "Hex nut, nylon, 3 mm, pack of 1")).toHaveValue("1.70");
  await says(page, "Changed: 10");
});

test("starts from the price of now, and rounds to the cent", async ({ page }) => {
  const name = "Hex nut, nylon, 16 mm, pack of 1";
  await search(page).fill("hex nylon 16");
  await setPrice(page, name, "2.00");
  await above(page, "Percent").fill("3.4");
  await press(page, "Change prices");
  await expect(price(page, name)).toHaveValue("2.07");
  await press(page, "Change prices"); // 2.14038
  await expect(price(page, name)).toHaveValue("2.14");
  await says(row(page, name), "was $2.05");
  await above(page, "Percent").fill("-50");
  await press(page, "Change prices");
  await expect(price(page, name)).toHaveValue("1.07");
  await above(page, "Percent").fill("");
  await press(page, "Change prices").catch(() => {}); // the button may also be disabled now
  await settle(page);
  await expect(price(page, name)).toHaveValue("1.07");
});

test("changes and resets all 4800 prices [repaint]", async ({ page }) => {
  const [first, last] = ["Wood screw, steel, 3 mm, pack of 1", "Box hinge, white, 25 mm, pack of 500"];
  await above(page, "Percent").fill("100");
  await press(page, "Change prices");
  await says(page, "Changed: 4800");
  await expect(price(page, first)).toHaveValue("2.00");
  await search(page).fill("box white 25 mm 500");
  await expect(price(page, last)).toHaveValue("24.70");
  await press(page, "Reset all");
  await says(page, "Changed: 0");
  await expect(price(page, last)).toHaveValue("12.35");
  await search(page).fill("");
  await expect(price(page, first)).toHaveValue("1.00");
  await expectShowing(page, 0, "was");
});

test("shows only what is changed, together with a search [repaint]", async ({ page }) => {
  await search(page).fill("copper box 12 200");
  await setPrice(page, "Box hinge, copper, 12 mm, pack of 200", "11");
  await search(page).fill("");
  await setPrice(page, "Wood screw, steel, 3 mm, pack of 5", "2.50");
  await choose(above(page, "Only changed"));
  await expectParts(page, 2, "Wood screw, steel, 3 mm, pack of 5", "Box hinge, copper, 12 mm, pack of 200");
  await expectShowing(page, 2);
  await search(page).fill("hinge");
  await expectParts(page, 1, "Box hinge, copper, 12 mm, pack of 200");
  await button(items(page).first(), "Reset").click();
  await says(page, "Found: 0");
  await says(page, "Changed: 1");
  await expectShowing(page, 0);
  await search(page).fill("");
  await expectParts(page, 1, "Wood screw, steel, 3 mm, pack of 5");
  await choose(above(page, "Only changed"));
  await says(page, "Found: 4800");
});

test("keeps a changed price whatever is searched next", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await setPrice(page, name, "2.50");
  await search(page).fill("nylon");
  await expectParts(page, 800, "Wood screw, nylon, 3 mm, pack of 1");
  await expectShowing(page, 0, "was");
  await search(page).fill("steel");
  await expect(price(page, name)).toHaveValue("2.50");
  await says(row(page, name), "was $2.00");
  await expect(price(page, "Wood screw, steel, 3 mm, pack of 1")).toHaveValue("1.00");
});

test("Reset all also resets what is not found now", async ({ page }) => {
  const name = "Wood screw, steel, 3 mm, pack of 5";
  await setPrice(page, name, "2.50");
  await search(page).fill("brass");
  await setPrice(page, "Wood screw, brass, 3 mm, pack of 1", "9.00");
  await says(page, "Changed: 2");
  await press(page, "Reset all");
  await says(page, "Changed: 0");
  await expect(price(page, "Wood screw, brass, 3 mm, pack of 1")).toHaveValue("1.10");
  await search(page).fill("");
  await expect(price(page, name)).toHaveValue("2.00");
});

test("the list stays where it is when a price changes", async ({ page }) => {
  const name = "Wood screw, steel, 12 mm, pack of 1";
  await scrollTo(page, name);
  await price(page, name).click();
  const top = async () => (await row(page, name).boundingBox())?.y;
  const before = await top();
  await price(page, name).fill("9.00");
  await price(page, name).press("Enter");
  await says(row(page, name), "was $1.30");
  expect(Math.abs((await top()) - before)).toBeLessThan(20);
  await button(row(page, name), "Reset").click();
  await saysNot(row(page, name), "was");
  await expect(row(page, name)).toBeInViewport();
});
