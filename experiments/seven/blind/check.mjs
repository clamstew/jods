// node check.mjs [folder] [number of one check]: starts `node server.js` in that folder and uses the app like people do (task.md), in Chromium.
// With no folder, it uses the folder of this script: task.md says to build the app there.
// It knows nothing about the library that the app was made with. Each check has a new server, new data and new people
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { launch } from "../browser.mjs";
const here = import.meta.dirname ?? fileURLToPath(new URL(".", import.meta.url));
const folder = resolve(process.argv[2] ?? here);
if (!process.env.START && !existsSync(resolve(folder, "server.js"))) {
  console.error("usage: node check.mjs [folder] [number of one check]");
  process.exit(1);
}
const only = +process.argv[3], browser = await launch();
// START="/path/bin/jods.mjs todo-app.js --data DATA" for an app without a server.js of its own: DATA is the folder for what has to stay
// RUN=/path/bun: another program than node
const start = (data) => process.env.START?.replace("DATA", data).split(" ") ?? ["server.js"];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (what, ms, fn) => { const end = Date.now() + ms; let is; for (;;) { is = await fn(); if (is === true) return; if (Date.now() > end) throw Error(`${what}: ${typeof is === "string" ? is : JSON.stringify(is)}`); await wait(40); } };
const port = () => new Promise((done) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });

class World {
  files = new Map(); contexts = []; errors = []; log = ""; isUp = false;
  async start() { this.data = mkdtempSync(tmpdir() + "/todo-"); this.port = await port(); this.url = `http://localhost:${this.port}/`; await this.up(); }
  async up() {
    this.child = spawn(process.env.RUN ?? process.execPath, start(this.data), { cwd: folder, env: { ...process.env, PORT: this.port, DATA: this.data } });
    for (const s of ["stdout", "stderr"]) this.child[s].on("data", (d) => (this.log += d));
    await until("the server does not start", 10000, async () => { try { return (await fetch(this.url)).ok; } catch (e) { return String(e.cause || e) + this.log.slice(-300); } });
    this.isUp = true;
  }
  async down() { this.isUp = false; const gone = new Promise((done) => this.child.once("exit", done)); this.child.kill("SIGKILL"); await gone; }
  /** Somebody with an own computer. While the server is away, the files of the page come from here */
  async person() {
    const context = await browser.newContext(); this.contexts.push(context);
    context.on("response", async (r) => { try { if (this.isUp && r.ok() && !["fetch", "xhr", "eventsource", "websocket"].includes(r.request().resourceType())) this.files.set(r.url(), { status: 200, headers: r.headers(), body: await r.body() }); } catch {} });
    await context.route("**/*", (route) => { const f = this.files.get(route.request().url()); return this.isUp ? route.continue().catch(() => {}) : f ? route.fulfill(f) : route.abort(); });
    const page = await context.newPage(); page.on("pageerror", (e) => this.errors.push(e.message));
    await page.goto(this.url); await page.waitForSelector("#new");
    return page;
  }
  async two(...tasks) { const a = await this.person(), b = await this.person(); for (const t of tasks) await add(a, t), await wait(30); await all([a, b], tasks); await wait(1500); return [a, b]; }
  async end() { for (const c of this.contexts) await c.close(); if (this.child.exitCode === null) this.child.kill("SIGKILL"); rmSync(this.data, { recursive: true, force: true }); }
}
const TEXT = 'input[type="text"], input:not([type])';
const rows = (p) => p.evaluate((t) => [...document.querySelectorAll("li")].map((li) => (li.querySelector('input[type="checkbox"]')?.checked ? "x " : "") + li.querySelector(t)?.value), TEXT);
/** Everybody has these tasks. "x Milk" is ticked. A function gets the list and says if it is right */
const all = (people, want, ms = 5000) => until("not the same or not right", ms, async () => {
  const lists = await Promise.all(people.map(rows)), text = JSON.stringify(lists);
  return (lists.every((l) => JSON.stringify(l) === JSON.stringify(lists[0])) && (typeof want === "function" ? want(lists[0]) : JSON.stringify(lists[0]) === JSON.stringify(want))) || `${text}${typeof want === "function" ? "" : ", should be " + JSON.stringify(want)}`;
});
const add = async (p, text) => { await p.fill("#new", text); await p.press("#new", "Enter"); };
const field = (p, i) => p.locator("li").nth(i).locator(TEXT);
const tick = (p, i) => p.locator("li").nth(i).locator('input[type="checkbox"]').click();
const remove = (p, i) => p.locator("li").nth(i).locator("button.remove").click();
const edit = async (p, i, text) => { await field(p, i).click(); await p.keyboard.press("Control+A"); await p.keyboard.type(text, { delay: 15 }); };
const status = (people, want, ms = 15000) => until("status", ms, async () => { const s = await Promise.all(people.map((p) => p.textContent("#status"))); return s.every((x) => x.trim().toLowerCase() === want) || JSON.stringify(s); });
const has = (...want) => (l) => l.length === want.length && want.every((x) => l.includes(x));
const enabled = (p, id, want) => until(`${id} enabled`, 2000, async () => (await p.isEnabled(id)) === want || !want);

const checks = [
  ["one adds, the other one sees it", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await add(b, "Bread"); await all([a, b], ["Milk", "Eggs", "Bread"]); }],
  ["a tick, a new text, a removed task", async (w) => { const [a, b] = await w.two("Milk", "Eggs", "Bread"); await tick(b, 0); await all([a, b], ["x Milk", "Eggs", "Bread"]); await edit(a, 1, "Six eggs"); await all([a, b], ["x Milk", "Six eggs", "Bread"]); await remove(b, 0); await all([a, b], ["Six eggs", "Bread"]); }],
  ["at the same time: one changes the text, the other one ticks", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); for (let i = 0; i < 2; i++) await Promise.all([edit(a, i, "Oat milk " + i), wait(100).then(() => tick(b, i))]); await all([a, b], ["x Oat milk 0", "x Oat milk 1"]); }],
  ["nobody is disturbed while changing a text", async (w) => {
    const [a, b] = await w.two("Milk", "Eggs", "Bread"); await field(a, 1).click(); await a.keyboard.press("End");
    await Promise.all([a.keyboard.type(" from the farm", { delay: 90 }), (async () => { await wait(200); await add(b, "Tea"); await wait(200); await tick(b, 1); await wait(200); await remove(b, 0); })()]);
    await all([a, b], ["x Eggs from the farm", "Bread", "Tea"]);
    await until("focus", 1000, () => a.evaluate((t) => document.activeElement === document.querySelector("li").querySelector(t), TEXT));
  }],
  ["nobody is disturbed while writing a new task", async (w) => { const [a, b] = await w.two("Milk"); await a.click("#new"); await Promise.all([a.keyboard.type("Honey and jam", { delay: 90 }), (async () => { await wait(200); await add(b, "Tea"); await wait(200); await tick(b, 0); })()]); await a.keyboard.press("Enter"); await all([a, b], ["x Milk", "Tea", "Honey and jam"]); }],
  ["it says when the server is away, and connects again", async (w) => { const people = await w.two("Milk"); await status(people, "online"); await w.down(); await status(people, "offline"); await wait(3000); await w.up(); await status(people, "online", 20000); await add(people[0], "Tea"); await all(people, ["Milk", "Tea"]); }],
  ["the server is away: both go on, later everybody has everything", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await w.down(); await status([a, b], "offline"); await add(a, "Tea"); await tick(a, 0); await add(b, "Jam"); await edit(b, 1, "Six eggs"); await all([a], ["x Milk", "Eggs", "Tea"]); await all([b], ["Milk", "Six eggs", "Jam"]); await w.up(); await all([a, b], has("x Milk", "Six eggs", "Tea", "Jam"), 25000); }],
  ["away, the same task: one changes the text, the other one ticks", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await w.down(); await status([a, b], "offline"); await edit(a, 0, "Oat milk"); await tick(b, 0); await w.up(); await all([a, b], ["x Oat milk", "Eggs"], 25000); }],
  ["away, and the page is loaded again", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await w.down(); await status([a, b], "offline"); await add(a, "Tea"); await tick(a, 1); await wait(1000); await a.reload(); await all([a], ["Milk", "x Eggs", "Tea"]); await remove(a, 0); await wait(1000); await w.up(); await all([a, b], ["x Eggs", "Tea"], 25000); }],
  ["away, the page is closed, and opened again when the server is back", async (w) => { const [a, b] = await w.two("Milk"); await w.down(); await status([a], "offline"); await add(a, "Tea"); await wait(1000); const { context } = { context: a.context() }; await a.close(); await w.up(); const again = await context.newPage(); await again.goto(w.url); await all([again, b], ["Milk", "Tea"], 25000); }],
  ["away: one removes a task, the other one another", async (w) => { const [a, b] = await w.two("Milk", "Eggs", "Bread", "Tea"); await w.down(); await status([a, b], "offline"); await remove(a, 0); await remove(b, 2); await tick(b, 1); await w.up(); await all([a, b], ["x Eggs", "Tea"], 25000); }],
  ["undo takes back only what I did", async (w) => { const [a, b] = await w.two("Milk"); await add(a, "Mine"); await all([a, b], ["Milk", "Mine"]); await add(b, "Yours"); await all([a, b], ["Milk", "Mine", "Yours"]); await enabled(a, "#undo", true); await a.click("#undo"); await all([a, b], ["Milk", "Yours"]); await b.click("#undo"); await all([a, b], ["Milk"]); }],
  ["undo of my text leaves the tick of somebody else", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await edit(a, 0, "Oat milk"); await all([a, b], ["Oat milk", "Eggs"]); await tick(b, 0); await all([a, b], ["x Oat milk", "Eggs"]); await a.click("#undo"); await all([a, b], ["x Milk", "Eggs"]); }],
  ["undo brings a removed task back to its place", async (w) => { const [a, b] = await w.two("Milk", "Eggs", "Bread"); await tick(b, 1); await all([a, b], ["Milk", "x Eggs", "Bread"]); await remove(a, 1); await all([a, b], ["Milk", "Bread"]); await add(b, "Tea"); await all([a, b], ["Milk", "Bread", "Tea"]); await a.click("#undo"); await all([a, b], ["Milk", "x Eggs", "Bread", "Tea"]); }],
  ["redo", async (w) => { const [a, b] = await w.two("Milk"); await tick(a, 0); await all([a, b], ["x Milk"]); await add(b, "Tea"); await all([a, b], ["x Milk", "Tea"]); await a.click("#undo"); await all([a, b], ["Milk", "Tea"]); await enabled(a, "#redo", true); await a.click("#redo"); await all([a, b], ["x Milk", "Tea"]); await until("redo is off", 2000, () => a.isDisabled("#redo")); }],
  ["a text that is typed in one go is one step", async (w) => { const [a, b] = await w.two("Milk"); await field(a, 0).click(); await a.keyboard.press("End"); await a.keyboard.type(" and cheese", { delay: 60 }); await all([a, b], ["Milk and cheese"]); await a.click("#undo"); await all([a, b], ["Milk"]); }],
  ["who only opens the page has nothing to undo", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); const c = await w.person(); await all([c], ["Milk", "Eggs"]); await wait(500); if (await c.isEnabled("#undo")) { await c.click("#undo"); await wait(500); } await all([a, b, c], ["Milk", "Eggs"]); await until("undo is off", 500, () => c.isDisabled("#undo")); }],
  ["undo while the server is away", async (w) => { const [a, b] = await w.two("Milk"); await add(a, "Mine"); await all([a, b], ["Milk", "Mine"]); await w.down(); await status([a, b], "offline"); await a.click("#undo"); await all([a], ["Milk"]); await tick(b, 0); await w.up(); await all([a, b], ["x Milk"], 25000); }],
  ["the server is killed and started again", async (w) => { const [a, b] = await w.two("Milk", "Eggs"); await tick(b, 1); await all([a, b], ["Milk", "x Eggs"]); await wait(1000); for (const c of w.contexts.splice(0)) await c.close(); await w.down(); await w.up(); await all([await w.person()], ["Milk", "x Eggs"]); }],
  ["killed while somebody works: nothing twice, nothing missing", async (w) => { const [a, b] = await w.two("Milk"), more = Array.from({ length: 12 }, (_, i) => "Task " + i); await Promise.all([(async () => { for (const t of more) await add(a, t), await wait(150); })(), (async () => { await wait(700); await w.down(); await wait(400); await w.up(); })()]); await all([a, b], ["Milk", ...more], 25000); }],
];

let right = 0, bytes = 0;
for (const [i, [name, fn]] of checks.entries()) {
  if (only && only !== i + 1) continue;
  const w = new World();
  try {
    await w.start();
    await Promise.race([fn(w), wait(90000).then(() => { throw Error("not ready after 90 seconds"); })]);
    right++; console.log("ok   ", i + 1, name);
  } catch (e) { console.log("WRONG", i + 1, name, "\n        " + e.message.split("\n")[0].slice(0, 400), w.errors.length ? "\n        error on the page: " + w.errors[0] : ""); }
  bytes ||= [...w.files.values()].filter((f) => /javascript/.test(f.headers["content-type"])).reduce((n, f) => n + gzipSync(f.body, { level: 9 }).length, 0);
  await w.end().catch(() => {});
}
console.log(`${right} of ${only ? 1 : checks.length} right. JavaScript of the page: ${bytes} bytes gzip`);
await browser.close();
process.exit();
