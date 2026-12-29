// node test.mjs: the board in a real browser with a real server that ends and starts again. Needs `ws` and playwright
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const PORT = 4710, dir = mkdtempSync(tmpdir() + "/jods-app-"), url = `http://localhost:${PORT}/`;
let server, fails = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const start = async () => {
  server = spawn("node", [fileURLToPath(new URL("server.mjs", import.meta.url))], { cwd: dir, env: { ...process.env, PORT }, stdio: "inherit" });
  for (let i = 0; i < 100; i++) { try { await fetch(url); return; } catch { await wait(50); } }
};
const stop = () => new Promise((done) => (server.on("exit", done), server.kill("SIGKILL")));
const is = (what, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; console.log(ok ? "ok   " : "WRONG", what, ok ? "" : `\n      is  ${JSON.stringify(a)}\n      not ${JSON.stringify(b)}`); };
/** Looks until it is so, at most 8 seconds */
const soon = async (what, get, want) => { const end = Date.now() + 8000; let v; do { v = await get(); if (JSON.stringify(v) === JSON.stringify(want)) break; await wait(30); } while (Date.now() < end); is(what, v, want); };

await start();
const browser = await chromium.launch();
const person = async () => { const c = await browser.newContext(); c.setDefaultTimeout(8000); return c; };
const open = async (context) => { const page = await context.newPage(); page.on("pageerror", (e) => is("no error in the page", e.message, "")); await page.goto(url); return page; };
const rows = (page) => page.locator("li").evaluateAll((all) => all.map((li) => (li.querySelector("[type=checkbox]").checked ? "x " : "") + li.querySelectorAll("input")[1].value));
const add = async (page, text) => { await page.fill("form input", text); await page.press("form input", "Enter"); };
const text = (page, i) => page.locator("li").nth(i).locator("input").nth(1);
const state = (page) => page.locator("p").innerText();
const click = (page, name) => page.getByRole("button", { name, exact: true }).click();

const ada = await person(), ben = await person();
const a = await open(ada), b = await open(ben);
await soon("both are online", async () => [await state(a), await state(b)], ["Online", "Online"]);
await add(a, "milk"); await add(b, "bread"); await add(a, "tea");
await soon("both see all", () => rows(b), ["milk", "bread", "tea"]);
await soon("in the same order", () => rows(a), ["milk", "bread", "tea"]);

await text(b, 0).focus(); await b.keyboard.press("Home"); await text(a, 0).press("End"); await a.keyboard.type("!!");
await soon("text comes while somebody else is in the field", () => rows(b), ["milk!!", "bread", "tea"]);
is("the caret stays where it was", await text(b, 0).evaluate((e) => [document.activeElement === e, e.selectionStart]), [true, 0]);

await stop();
await soon("the server is gone", () => state(a), "Offline");
await soon("for both", () => state(b), "Offline");
await a.locator("[type=checkbox]").nth(1).check(); await text(a, 2).fill("green tea"); await add(b, "salt"); await b.locator("li").nth(0).getByRole("button").click();
is("both can go on", [await rows(a), await rows(b)], [["milk!!", "x bread", "green tea"], ["bread", "tea", "salt"]]);
is("and see what waits", [await state(a), await state(b)], ["Offline, 2 not sent yet", "Offline, 2 not sent yet"]);
const second = await ada.newPage(); // the page itself comes from the server, so this tab opens when it is back
await a.close();
await start();
await second.goto(url);
await soon("the tab was closed, and a new one has it: it was saved, and is sent now", () => rows(second), ["x bread", "green tea", "salt"]);
await soon("the other one too", () => rows(b), ["x bread", "green tea", "salt"]);
await soon("nothing waits", async () => [await state(second), await state(b)], ["Online", "Online"]);

await click(b, "Undo");
await soon("undo of b brings the deleted row back, with what a did to it", () => rows(second), ["milk!!", "x bread", "green tea", "salt"]);
await click(b, "Undo"); await click(b, "Undo");
await soon("two more: only what b did goes", () => rows(second), ["milk!!", "green tea"]);
await click(b, "Redo"); await click(b, "Redo"); await click(b, "Redo");
await soon("redo three times", () => rows(second), ["x bread", "green tea", "salt"]);

const other = await open(ada);
await soon("two tabs", () => rows(other), ["x bread", "green tea", "salt"]);
await add(other, "eggs");
await soon("follow each other", () => rows(second), ["x bread", "green tea", "salt", "eggs"]);

await stop(); await start();
await soon("the server knows all again", async () => { const c = await browser.newContext(), page = await open(c), all = await rows(page); await c.close(); return all; }, ["x bread", "green tea", "salt", "eggs"]);
console.log("the file:", statSync(dir + "/board.jsonl").size, "bytes,", readFileSync(dir + "/board.jsonl", "utf8").split("\n").length - 1, "lines");
console.log(fails ? fails + " WRONG" : "all right");
await browser.close(); await stop(); rmSync(dir, { recursive: true });
process.exit(fails ? 1 : 0);
