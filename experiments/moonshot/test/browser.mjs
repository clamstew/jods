// Runs the todo example and a props component in real Chromium.
// Usage: node test/browser.mjs <scratch dir for the bundle>
import { createRequire } from "node:module";
import { realpathSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || ".", "browser-test");
mkdirSync(out, { recursive: true });
const require = createRequire(realpathSync(resolve(here, "../../../node_modules/vite/package.json")));
const esbuild = require("esbuild");
const { chromium } = require("playwright");
writeFileSync(resolve(out, "entry.js"), `
  import { todos } from "${resolve(here, "../examples/todo-moonshot.js")}";
  import { store, html, JodsElement, undo, settled } from "${resolve(here, "../src/index.ts")}";
  class Badge extends JodsElement {
    static shadow = true;
    static props = { label: "", maxItems: 10, disabled: false, user: null };
    render() { return html\`<b ?disabled=\${this.disabled}>\${this.label} (\${this.maxItems}) \${this.user ? this.user.name : "nobody"}</b>\`; }
  }
  Badge.define("x-badge");
  window.app = { todos, history: undo(todos), settled };
`);
await esbuild.build({ entryPoints: [resolve(out, "entry.js")], outfile: resolve(out, "bundle.js"), bundle: true, format: "iife", logLevel: "error" });
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.setContent('<!doctype html><body><x-todo-list></x-todo-list><x-badge label="Orders" max-items="20"></x-badge></body>');
await page.addScriptTag({ path: resolve(out, "bundle.js") });
const texts = () => page.$$eval("x-todo-list li input:not([type=checkbox])", (els) => els.map((e) => e.value));

assert.deepEqual(await texts(), ["Try jods"]);
await page.fill("x-todo-list form input", "second");
await page.click("x-todo-list form button");
await page.fill("x-todo-list form input", "third");
await page.press("x-todo-list form input", "Enter");
assert.deepEqual(await texts(), ["Try jods", "second", "third"]);
assert.equal(await page.inputValue("x-todo-list form input"), "", "draft cleared");

// Typing in a row keeps the same input element and focus.
const second = page.locator("x-todo-list li").nth(1).locator("input:not([type=checkbox])");
await second.focus();
await page.keyboard.type("!!");
assert.deepEqual(await texts(), ["Try jods", "second!!", "third"]);
assert.equal(await page.evaluate(() => document.activeElement === document.querySelectorAll("x-todo-list li")[1].querySelector("input:not([type=checkbox])")), true, "focus kept while typing");

// Up moves the row's own DOM node.
await page.evaluate(() => { window.li = document.querySelectorAll("x-todo-list li")[2]; });
await page.locator("x-todo-list li").nth(2).getByText("Up").click();
assert.deepEqual(await texts(), ["Try jods", "third", "second!!"]);
assert.equal(await page.evaluate(() => document.querySelectorAll("x-todo-list li")[1] === window.li), true, "moved row kept its node");
await page.locator("x-todo-list li").nth(0).locator("input[type=checkbox]").check();
assert.equal(await page.locator("x-todo-list li.done").count(), 1);
assert.equal(await page.evaluate(() => app.todos.left), 2);
await page.locator("x-todo-list li").nth(1).getByText("Delete").click();
assert.deepEqual(await texts(), ["Try jods", "second!!"]);

// Undo: one step per event, and the deleted row comes back as the same DOM-independent object.
assert.equal(await page.evaluate(async () => { app.history.back(); await app.settled(); return [...document.querySelectorAll("x-todo-list li input:not([type=checkbox])")].map((e) => e.value).join(); }), "Try jods,third,second!!");
assert.equal(await page.evaluate(async () => { app.history.back(); await app.settled(); return document.querySelectorAll("x-todo-list li.done").length; }), 0);

// Props: attributes, properties, shadow root.
const badge = () => page.evaluate(() => document.querySelector("x-badge").shadowRoot.textContent);
assert.equal(await badge(), "Orders (20) nobody");
await page.evaluate(async () => { const b = document.querySelector("x-badge"); b.user = { name: "Pip" }; b.maxItems = 5; b.setAttribute("label", "Late"); b.toggleAttribute("disabled", true); await app.settled(); await app.settled(); });
assert.equal(await badge(), "Late (5) Pip");
assert.equal(await page.evaluate(() => document.querySelector("x-badge").shadowRoot.querySelector("b").hasAttribute("disabled")), true);
assert.deepEqual(errors, []);
await browser.close();
console.log("browser ok");
