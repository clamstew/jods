// MODULES=<folder with node_modules: this build of jods, express, ws, esbuild> node usage-test.mjs [guide, USAGE.md]
// COMMAND=<path to bin/jods.mjs>: the page of the guide without its server, as `npx jods` starts it
// Takes the two files out of USAGE.md, runs them, and uses the page with two people in Chromium. So the guide is right
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { launch } from "./browser.mjs";
const modules = process.env.MODULES + "/node_modules", { buildSync } = createRequire(modules + "/x")("esbuild");
const [page, server] = [...readFileSync(process.argv[2] || new URL("USAGE.md", import.meta.url), "utf8").matchAll(/```js\n([^]*?)```/g)].map((m) => m[1]);
const dir = mkdtempSync(tmpdir() + "/jods-usage-"), PORT = 4720, url = `http://localhost:${PORT}/`;
let fails = 0, run; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const is = (what, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; console.log(ok ? "ok   " : "WRONG", what, ok ? "" : `\n      is  ${JSON.stringify(a)}\n      not ${JSON.stringify(b)}`); };
const soon = async (what, get, want) => { const end = Date.now() + 8000; let v; do { v = await get(); if (JSON.stringify(v) === JSON.stringify(want)) break; await wait(30); } while (Date.now() < end); is(what, v, want); };
mkdirSync(dir + "/public"); symlinkSync(modules, dir + "/node_modules"); writeFileSync(dir + "/package.json", '{"type":"module"}');
const { COMMAND } = process.env, name = COMMAND ? "todo-app.js" : "page.js"; writeFileSync(dir + "/" + name, page); writeFileSync(dir + "/server.js", server.replace("3000", String(PORT)));
if (!COMMAND) writeFileSync(dir + "/public/index.html", '<!doctype html><title>To do</title><todo-app></todo-app><script type="module" src="page.js"></script>');
if (!COMMAND) buildSync({ entryPoints: [dir + "/page.js"], bundle: true, format: "esm", outfile: dir + "/public/page.js", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined" }, preserveSymlinks: true, absWorkingDir: dir });
const start = async () => { run = spawn("node", COMMAND ? [COMMAND, name, "--port", PORT] : ["server.js"], { cwd: dir, stdio: COMMAND ? "ignore" : "inherit" }); for (let i = 0; i < 100; i++) try { await fetch(url); return; } catch { await wait(50); } }, stop = () => new Promise((r) => (run.on("exit", r), run.kill("SIGKILL")));
await start();
const browser = await launch(), person = async () => { const p = await (await browser.newContext()).newPage(); p.on("pageerror", (e) => is("no error in the page", e.message, "")); await p.goto(url); return p; };
const rows = (p) => p.locator("li").evaluateAll((all) => all.map((li) => (li.querySelector("[type=checkbox]").checked ? "x " : "") + li.querySelectorAll("input")[1].value)), add = async (p, t) => { await p.fill("form input", t); await p.press("form input", "Enter"); }, says = (p) => p.locator("p").allInnerTexts(), click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const a = await person(), b = await person();
await add(a, "milk"); await add(b, "bread"); await soon("both see both", async () => (await rows(a)).length + (await rows(b)).length, 4);
await a.locator("li", { has: a.locator("[type=checkbox]") }).nth(0).locator("[type=checkbox]").check(); await soon("a tick, and how many are left", () => says(b), ["1 left", "Online"]);
await stop(); await soon("offline", () => says(a), ["1 left", "Offline"]); await add(a, "tea"); await soon("one waits", () => says(a), ["2 left", "Offline, 1 not sent yet"]);
await start(); await soon("later everybody has it", async () => (await rows(b)).length, 3); await soon("nothing waits", () => says(a), ["2 left", "Online"]);
await click(b, "Undo"); await soon("undo of b takes back only the own row", async () => (await rows(a)).map((t) => t.replace("x ", "")), ["milk", "tea"]); await click(b, "Redo"); await soon("redo", async () => (await rows(a)).length, 3);
await stop(); await browser.close(); rmSync(dir, { recursive: true }); console.log(fails ? fails + " WRONG" : "All right"); process.exit(fails ? 1 : 0);
