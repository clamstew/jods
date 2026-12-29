/**
 * Runs one bundled fixture from bench/wc in Chromium and throws when it does
 * not behave as described in bench/wc/README.md.
 */
import assert from "node:assert/strict";

const PAGES = {
  counter: "<my-counter></my-counter>",
  app: "<main><todo-app></todo-app></main><aside><todo-count></todo-count></aside>",
};

async function expectEqual(read, expected, what) {
  const end = Date.now() + 3000;
  let actual;
  for (;;) {
    actual = await read();
    try {
      assert.deepEqual(actual, expected);
      return;
    } catch (error) {
      if (Date.now() > end) {
        throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const text = (locator) => async () => (await locator.textContent({ timeout: 3000 })).trim();

async function checkCounter(page) {
  const count = text(page.locator("my-counter b"));
  await expectEqual(count, "0", "start");
  await page.locator("my-counter button").click();
  await expectEqual(count, "1", "after one click");
  await page.locator("my-counter button").click();
  await expectEqual(count, "2", "after two clicks");
}

async function checkApp(page) {
  const app = page.locator("todo-app");
  const input = app.locator("form input");
  const rows = app.locator("li");
  const row = (name) => rows.filter({ hasText: name });
  const shown = () =>
    rows.evaluateAll((all) =>
      all.map((li) => li.querySelector("span").textContent.trim() + (li.querySelector("input").checked ? " (done)" : ""))
    );
  const counts = async (n) => {
    await expectEqual(text(app.locator("p")), `${n} left`, "count in todo-app");
    await expectEqual(text(page.locator("todo-count span")), `${n} left`, "count in todo-count");
  };
  const add = async (value) => {
    await input.fill(value);
    await app.locator("form button").click();
  };
  const filter = (name) => app.locator("nav button", { hasText: name }).click();

  await counts(0);
  await add("   ");
  await add("one");
  await expectEqual(shown, ["one"], "add");
  await expectEqual(() => input.inputValue(), "", "input is cleared");
  await add("two");
  await add("three");
  await expectEqual(shown, ["one", "two", "three"], "add more");
  await counts(3);

  await row("two").locator("input").click();
  await expectEqual(shown, ["one", "two (done)", "three"], "toggle");
  await counts(2);
  await row("one").locator("input").click();
  await counts(1);
  await row("one").locator("input").click();
  await expectEqual(shown, ["one", "two (done)", "three"], "toggle back");
  await counts(2);

  await filter("active");
  await expectEqual(shown, ["one", "three"], "filter active");
  await filter("done");
  await expectEqual(shown, ["two (done)"], "filter done");
  await counts(2);
  await filter("all");
  await expectEqual(shown, ["one", "two (done)", "three"], "filter all");

  // The next row must not inherit the tick of the row that leaves.
  await filter("active");
  await row("one").locator("input").click();
  await expectEqual(shown, ["three"], "tick one of two rows under a filter");
  await filter("all");
  await row("one").locator("input").click();
  await expectEqual(shown, ["one", "two (done)", "three"], "untick after filtering");

  await row("one").locator("button").click();
  await expectEqual(shown, ["two (done)", "three"], "remove");
  await counts(1);
  await filter("active");
  await row("three").locator("input").click();
  await expectEqual(shown, [], "toggle while filtered");
  await counts(0);
}

export async function checkFixture(browser, fixture, code) {
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  try {
    const html = `<!doctype html><body>${PAGES[fixture]}<script type="module" src="/app.js"></script></body>`;
    await page.route("http://fixture.test/**", (route) =>
      route.request().url().endsWith("/app.js")
        ? route.fulfill({ contentType: "text/javascript", body: code })
        : route.fulfill({ contentType: "text/html", body: html })
    );
    await page.goto("http://fixture.test/");
    await (fixture === "counter" ? checkCounter(page) : checkApp(page));
    if (errors.length) throw new Error("page error");
  } catch (error) {
    throw new Error([error.message.split("\n")[0], ...errors].join(" | "));
  } finally {
    await page.close();
  }
}
