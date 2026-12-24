const { createServer } = require("node:http");
const { appendFileSync, readFileSync } = require("node:fs");
const { extname, join, normalize } = require("node:path");
const { test: base, expect } = require("playwright/test");

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

const test = base.extend({
  // The built app, on a port of its own.
  site: [
    async ({}, use) => {
      const dist = process.env.APP_DIST;
      const server = createServer((request, response) => {
        const path = normalize(new URL(request.url, "http://localhost").pathname);
        try {
          const file = readFileSync(join(dist, path === "/" ? "index.html" : path));
          response.writeHead(200, { "content-type": types[extname(path)] ?? "text/html" });
          response.end(file);
        } catch {
          response.writeHead(404).end();
        }
      });
      await new Promise((done) => server.listen(0, "127.0.0.1", done));
      await use(`http://127.0.0.1:${server.address().port}/`);
      server.closeAllConnections();
      server.close();
    },
    { scope: "worker" },
  ],

  // Writes down errors in the console. They do not fail a test, score.mjs counts them.
  context: async ({ context }, use, info) => {
    const write = (text) => {
      if (/Failed to load resource/.test(text)) return; // the browser's own line for a 500
      appendFileSync(
        process.env.APP_CONSOLE,
        JSON.stringify({ test: info.title, text: text.slice(0, 300) }) + "\n"
      );
    };
    context.on("weberror", (error) => write(`uncaught: ${error.error()}`));
    context.on("console", (message) => message.type() === "error" && write(message.text()));
    await use(context);
  },
});

/** Text as a user sees it: line breaks and indentation in the source do not count. */
const plain = (text) => text.replace(/\s+/g, " ").trim();

/** Text of all elements with this test id, in the order of the page. */
const texts = async (page, id) => (await page.getByTestId(id).allTextContents()).map(plain);

/** Values of all fields with this test id, in the order of the page. */
const values = (page, id) => page.getByTestId(id).evaluateAll((all) => all.map((el) => el.value));

const expectTexts = (page, id, wanted) => expect.poll(() => texts(page, id), id).toEqual(wanted);
const expectText = (locator, pattern) =>
  expect.poll(async () => plain(await locator.textContent())).toMatch(pattern);
const expectValues = (page, id, wanted) => expect.poll(() => values(page, id), id).toEqual(wanted);

/** Puts the caret after `position` letters, as a click in the middle of the text does. */
async function setCaret(field, position) {
  await field.focus();
  await field.evaluate((el, at) => el.setSelectionRange(at, at), position);
}

const caret = (field) => field.evaluate((el) => [el.selectionStart, el.selectionEnd]);

/** Fills localStorage until not even ten more letters fit. */
const fillStorage = (page) =>
  page.evaluate(() => {
    let filler = "";
    for (let size = 5 * 1024 * 1024; size >= 4; size = Math.floor(size / 2)) {
      try {
        localStorage.setItem("filler", filler + "x".repeat(size));
        filler += "x".repeat(size);
      } catch {
        // too much, try half
      }
    }
  });
const emptyStorage = (page) => page.evaluate(() => localStorage.removeItem("filler"));

/** Changes everything the app has saved, while the app is not open. */
async function damageStorage(page, site, how) {
  await page.goto(`${site}not-there`);
  const count = await page.evaluate((how) => {
    const arraysToText = (value) => {
      if (Array.isArray(value)) return "damaged";
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, arraysToText(v)]));
    };
    const keys = Object.keys(localStorage);
    for (const key of keys) {
      const text = localStorage.getItem(key);
      if (how === "cut") localStorage.setItem(key, text.slice(0, Math.ceil(text.length / 2)));
      else {
        try {
          localStorage.setItem(key, JSON.stringify(arraysToText(JSON.parse(text))));
        } catch {
          localStorage.setItem(key, '"damaged"');
        }
      }
    }
    return keys.length;
  }, how);
  expect(count, "the app saved something in localStorage").toBeGreaterThan(0);
  await page.goto(site);
}

module.exports = {
  test, expect, texts, values, expectText, expectTexts, expectValues,
  setCaret, caret, fillStorage, emptyStorage, damageStorage,
};
