// node scripts/trial/sync-real.mjs [seconds] [pages]: Chrome pages with real sockets. sync-server.mjs is killed again and again while everybody
// changes everything, pages go offline, and are closed and opened. In the end all must have the same, and no change may be lost.
// CHROME=/path/to/chrome takes that one.
import { fork } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const load = createRequire(import.meta.url), { chromium } = load("@playwright/test");
const [, , seconds = 15, count = 3] = process.argv, port = 8931, log = join(mkdtempSync(join(tmpdir(), "jods-")), "board.log"), wait = (ms) => new Promise((done) => setTimeout(done, ms));
let server, kills = 0, closed = 0, next = 0;
const boot = async () => { server = fork(new URL("./sync-server.mjs", import.meta.url), [port, log]); await new Promise((done) => server.once("message", done)); };
process.on("exit", () => server?.kill());
await boot();
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), pages = [], made = {};
/** Changes something every few milliseconds, and counts it in a key of its own */
const play = (me) => {
  let n = 0, ids = 0;
  const { board } = window, int = (n) => Math.floor(Math.random() * n), row = () => board.tasks[int(board.tasks.length)], item = () => ({ id: me + "-" + ++ids, text: "t" + int(99), done: false });
  const acts = [() => board.tasks.push(item()), () => board.tasks.unshift(item()), () => board.tasks.splice(int(board.tasks.length), 1), () => board.tasks.splice(int(board.tasks.length), 1), () => board.tasks.splice(int(board.tasks.length), 0, ...board.tasks.splice(int(board.tasks.length), 1)), () => (row().done = !row().done), () => (row().text = "x" + int(99)), () => (row().notes = [int(9), { deep: int(9) }]), () => delete row().notes, () => (board.title = "Board " + int(99)), () => (board["free" + int(3)] = { v: int(9) }), () => delete board["free" + int(3)], () => (board.tasks = board.tasks.filter((t) => !t.done))];
  const timer = setInterval(() => { try { acts[int(acts.length)](); } catch {} board["made" + me] = ++n; }, 20);
  window.halt = () => (clearInterval(timer), n);
};
const open = async (all) => { const me = next++, page = await all.newPage(); page.me = me; page.on("pageerror", (e) => console.log("page", me, String(e).slice(0, 300))); await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.board); await page.evaluate(play, me); pages.push(page); };
for (let i = 0; i < +count; i++) await open(await browser.newContext()); // each one has a localStorage of its own
for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
  await wait(200 + Math.random() * 900);
  const which = Math.random();
  if (which < 0.4) { server.kill("SIGKILL"); kills++; await wait(Math.random() * 400); await boot(); }
  else if (which < 0.7) await pages[Math.floor(Math.random() * pages.length)].context().setOffline(true).then(() => wait(200)).then(() => Promise.all(pages.map((p) => p.context().setOffline(false))));
  else { const [page] = pages.splice(Math.floor(Math.random() * pages.length), 1), all = page.context(); made[page.me] = await page.evaluate(() => window.halt()); server.kill("SIGKILL"); await page.close(); closed++; await wait(100); await boot(); await open(all); } // closed while the server is away
}
for (const page of pages) made[page.me] = await page.evaluate(() => window.halt());
await wait(3000);
const text = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const data = [await new Promise((done) => { server.once("message", done); server.send("?"); })]; for (const page of pages) data.push(await page.evaluate(() => JSON.parse(JSON.stringify(window.board))));
const shown = await Promise.all(pages.map((p) => p.evaluate(() => [document.querySelector("h1").textContent, ...[...document.querySelectorAll("li")].map((li) => li.children[0].checked + li.children[1].value)].join("|")))), same = new Set(data.map(text)).size === 1 && new Set(shown).size === 1, lost = Object.entries(made).filter(([me, n]) => (data[0]["made" + me] ?? 0) !== n);
console.log(`${count} pages, ${Object.values(made).reduce((a, n) => a + n, 0)} changes, server killed ${kills + closed} times, pages closed ${closed} times`); console.log("all the same:", same, "| changes lost:", lost.length ? lost.join(" ") : "none");
if (!same) data.forEach((x, i) => console.log(i ? "page" : "server", text(x).slice(0, 600)));
await browser.close(); server.kill(); process.exit(same && !lost.length ? 0 : 1);
