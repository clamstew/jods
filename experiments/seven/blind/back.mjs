// node back.mjs <folder of an app> [seconds]: a page with an open connection is left, somebody else changes the list, and then Back.
// Browsers keep such a page in memory, or not. In both cases it has to be online again and has to have the change.
// BROWSER=firefox AT=/path/to/firefox: see ../browser.mjs. BROWSER=webdriver: a normal WebKit, or Safari on a Mac: see ../webdriver.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "../browser.mjs";
import { webdriver } from "../webdriver.mjs";

const [folder, seconds = 1] = process.argv.slice(2), wait = (ms) => new Promise((done) => setTimeout(done, ms));
if (!folder) throw new Error("node back.mjs <folder of an app> [seconds]");
const port = 5200 + Math.floor(Math.random() * 500), url = `http://localhost:${port}/`, data = mkdtempSync(join(tmpdir(), "back-"));
const server = spawn("node", ["server.js"], { cwd: folder, stdio: "ignore", env: { ...process.env, PORT: port, DATA: data } });
for (let i = 0; i < 200 && !(await fetch(url).catch(() => 0)); i++) await wait(50);

/** Two people with a browser each */
const person = async (own) => {
  if (own && process.env.BROWSER === "webdriver") return webdriver();
  const keep = own && (process.env.BROWSER || "chromium") === "chromium" && { channel: "chromium", ignoreDefaultArgs: ["--disable-back-forward-cache"] };
  const browser = await launch(own ? keep : {}, !own && "chromium"), page = await (await browser.newContext()).newPage();
  const write = async (css, text) => (await page.fill(css, text), await page.press(css, "Enter"));
  return { name: `${browser.browserType().name()} ${browser.version()}`, evaluate: (fn) => page.evaluate(fn), goto: (to) => page.goto(to), waitForFunction: (fn, given) => page.waitForFunction(fn, given), write, close: () => browser.close() };
};
const pip = await person(true), dew = await person(false);
const has = (texts) => document.querySelector("#status")?.textContent === "online" && [...document.querySelectorAll("li")].map((li) => li.querySelector("input:not([type=checkbox])").value).join() === texts;
try {
  for (const one of [pip, dew]) await one.goto(url);
  await pip.waitForFunction(has, "");
  await pip.write("#new", "one");
  await dew.waitForFunction(has, "one");
  await pip.evaluate(() => {
    window.isOld = true;
    addEventListener("pageshow", (e) => (window.kept = e.persisted));
  });
  await pip.goto(url + "somewhere-else");
  await dew.write("#new", "two");
  await wait(seconds * 1000);
  const start = Date.now();
  await pip.evaluate(() => void setTimeout(() => history.back()));
  await pip.waitForFunction(has, "one,two");
  const took = Date.now() - start, kept = await pip.evaluate(() => !!window.kept && window.isOld);
  await pip.write("#new", "three");
  await dew.waitForFunction(has, "one,two,three");
  console.log(`${pip.name}: all right. ${kept ? "The browser had kept the page" : "The page was loaded anew"}. After ${took} ms it was online and had what somebody else had written in the ${seconds} s before`);
} catch (error) {
  console.log(`${pip.name}: WRONG`, error.message);
  process.exitCode = 1;
} finally {
  await pip.close();
  await dew.close();
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit();
