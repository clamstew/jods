// Builds both pages, counts lines and bytes, and runs the same clicks on both in Chromium. `node check.mjs`
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url)), here = fileURLToPath(new URL(".", import.meta.url));
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const alias = { jods: root + "dist/index.js", "jods/element": root + "dist/element.js", "jods/html": root + "dist/html.js", "jods/live": root + "dist/live.js", "jods/history": root + "dist/history.js" };
const bundle = async (file, contents) => (await build({ ...(contents ? { stdin: { contents, resolveDir: here } } : { entryPoints: [here + file] }), alias, bundle: true, minify: true, write: false, format: "esm", target: "es2022", conditions: ["production"], logLevel: "error" })).outputFiles[0].text;
const gz = (text) => gzipSync(text, { level: 9 }).length;
const lines = (file) => readFileSync(here + file, "utf8").split("\n").filter((l) => l.trim() && !l.trim().startsWith("//")).length;

const base = `import { store } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; import { persist, sync } from "jods/live";`;
const use = (names) => `${base.replace("persist, sync", "persist, sync" + names)} console.log(store, JodsElement, html, persist, sync${names});`;
const a = gz(await bundle(0, use(""))), b = gz(await bundle(0, use(", draft")));
console.log(`size  page with store, element, html, persist, sync: ${a} B gzip. With draft: ${b} B. draft() costs ${b - a} B`);

const { chromium } = createRequire("/")("playwright");
const browser = await chromium.launch();
for (const file of ["with-draft.js", "by-hand.js"]) {
  const code = await bundle(file), page = await browser.newPage(), out = [];
  page.on("pageerror", (e) => out.push("ERROR " + e.message));
  await page.setContent(`<task-board></task-board><script type="module">${code}</script>`);
  const tasks = () => page.evaluate(() => board.tasks.map((t) => (t.done ? "[x] " : "") + t.text).join(", "));
  const plan = async () => (await page.locator("#plan li").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").replace(" Accept Reject", ""));
  const click = (row, name) => page.locator("#plan li", { hasText: row }).getByText(name).click({ timeout: 2000 }).catch((e) => out.push("ERROR " + e.message.split("\n")[0]));
  await page.click("#ask");
  out.push("1 asked, board is still: " + (await tasks()), "  plan: " + (await plan()).join(" | "));
  // somebody else, meanwhile: changes the text that the plan wants to change, deletes the row that it ticks, adds one
  await page.evaluate(() => { board.tasks[0].text = "Shop at the market"; board.tasks.splice(1, 1); board.tasks.unshift({ id: "x", text: "Call Bob", done: false }); });
  out.push("2 the board changed meanwhile: " + (await tasks()), "  plan: " + (await plan()).join(" | "));
  await click("remove", "Reject");
  out.push("3 rejected the removal. plan: " + (await plan()).join(" | "));
  await page.click("#all");
  out.push("4 accepted the rest: " + (await tasks()), "  plan: " + (await plan()).join(" | "));
  await page.click("#ask");
  out.push("5 asked again. plan: " + (await plan()).join(" | "));
  console.log(`\n${file}: ${lines(file)} lines, ${gz(code)} B gzip\n` + out.join("\n"));
  await page.close();
}
await browser.close();
