// node random.mjs <folder> [programs]: like check.mjs, but three people do things by chance. It uses only the page, so it works for every app that does task.md.
// env: SEED (first one), JOBS (worlds at once), STEPS, UNDO=0|1 (only without, only with), CLOCKS=0 (all clocks are right), SHOW=1 (what they did, of each wrong one)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { launch } from "../browser.mjs";
const { env } = process;
const folder = resolve(process.argv[2]), programs = +process.argv[3] || 20, browser = await launch();
// START="/path/bin/jods.mjs todo-app.js --data DATA" for an app without a server.js of its own: DATA is the folder for what has to stay.
// START=npm: what package.json has at "start"
const start = (data) => process.env.START?.replace("DATA", data).split(" ") ?? ["server.js"];
const run = (data, options) => process.env.START === "npm"
  ? spawn("sh", ["-c", "exec env " + JSON.parse(readFileSync(folder + "/package.json", "utf8")).scripts.start], { ...options, env: { ...options.env, PATH: folder + "/node_modules/.bin:" + process.env.PATH } })
  : spawn(process.execPath, start(data), options);
const wait = (ms) => new Promise((done) => setTimeout(done, ms)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const chance = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const listen = (fn) => new Promise((done) => { const s = createServer(fn).listen(0, () => done(s)); });
class Wrong extends Error {}
/** Firefox writes that into the errors of the page when a server is away. No code of the page threw it */
const byFirefox = /^(Firefox can.t establish a connection|The connection to ws\S+ was interrupted)/;

/** Runs in the page, in one go: nobody can come in between */
const act = ([what, i, text]) => {
  const li = document.querySelectorAll("li")[i], input = li?.querySelector('input[type="text"], input:not([type])'), box = li?.querySelector('input[type="checkbox"]');
  if (!li) return;
  const row = [input.value, box.checked];
  if (what === "tick") box.click();
  if (what === "remove") li.querySelector("button.remove").click();
  if (what === "edit") {
    input.focus(); input.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, composed: true, inputType: "insertText", data: text }));
    input.value = text; input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }));
  }
  return row;
};
const rows = (page) => page.evaluate(() => [...document.querySelectorAll("li")].map((li) => [li.querySelector('input[type="text"], input:not([type])').value, li.querySelector('input[type="checkbox"]').checked]));

async function world(seed) {
  const random = chance(seed), n = (k) => Math.floor(random() * k), log = [], say = (...x) => log.push(x.join(" ")), undo = env.UNDO ? env.UNDO === "1" : seed % 2 === 1;
  const data = mkdtempSync(tmpdir() + "/todo-"), free = await listen(), port = free.address().port; await new Promise((done) => free.close(done));
  let child, isUp = false, errors = [], count = 0; const people = [];
  const up = async () => { child = run(data, { cwd: folder, env: { ...env, PORT: port, DATA: data }, stdio: "ignore" }); for (let k = 0; ; k++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch {} if (k > 200) throw Error("the server does not start"); await wait(50); } isUp = true; };
  const down = async () => { isUp = false; const gone = new Promise((done) => child.once("exit", done)); child.kill("SIGKILL"); await gone; };
  /** Somebody with an own computer, an own clock and an own line to the server */
  const person = async (name, skew) => {
    const p = { name, skew, on: true, pages: [], files: new Map(), lines: new Set() };
    p.proxy = await listen((a) => { if (!p.on || !isUp) return a.destroy(); const b = connect(port, "localhost"); for (const [x, y] of [[a, b], [b, a]]) { p.lines.add(x); x.on("error", () => {}).on("close", () => { p.lines.delete(x); y.destroy(); }).pipe(y); } });
    p.url = `http://localhost:${p.proxy.address().port}/`; p.context = await browser.newContext(); people.push(p);
    if (skew) await p.context.addInitScript((skew) => { const { now } = Date, D = Date; globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(now() + skew); } static now() { return now() + skew; } }; }, skew);
    p.context.on("response", async (r) => { try { if (r.ok() && !["fetch", "xhr", "eventsource", "websocket"].includes(r.request().resourceType())) p.files.set(r.url(), { status: 200, headers: r.headers(), body: await r.body() }); } catch {} });
    await p.context.route("**/*", (route) => { const f = p.files.get(route.request().url()); return isUp && p.on ? route.continue().catch(() => {}) : f ? route.fulfill(f) : route.abort(); });
    await tab(p); return p;
  };
  const tab = async (p) => { const page = await p.context.newPage(); page.on("pageerror", (e) => !byFirefox.test(e.message) && errors.push(e.message)); await page.goto(p.url); await page.waitForSelector("#new", { state: "attached" }); p.pages.push(page); return page; };
  const cut = (p) => { p.on = false; for (const s of p.lines) s.destroy(); };
  const pages = () => people.flatMap((p) => p.pages);
  /** Everybody is connected and has the same, and it stays like that */
  const calm = async (what, ms = 30000) => {
    const end = Date.now() + ms; let last, since = 0;
    for (;;) {
      const status = await Promise.all(pages().map((x) => x.textContent("#status"))), lists = await Promise.all(pages().map(rows)), now = JSON.stringify(lists);
      if (status.every((s) => s.trim().toLowerCase() === "online") && lists.every((l) => same(l, lists[0]))) { if (now !== last) (last = now), (since = Date.now()); else if (Date.now() - since > 500) return lists[0]; } else last = undefined;
      if (Date.now() > end) throw new Wrong(`${what}: ${status.some((s) => s.trim().toLowerCase() !== "online") ? "not online " + status : "not the same"} ${now}`);
      await wait(60);
    }
  };
  // What they did. Each text is new, so it says which task it is and who wrote it
  const task = new Map(), parent = new Set(), gone = new Map(), ticks = new Map(), writer = new Map();
  const put = (map, k, who, v) => map.set(k, (map.get(k) || new Map()).set(who, v));
  /** Whose is what stands there now? Of what somebody brought back by undo: theirs, and that of all who wrote there before */
  const ever = new Map(), wrote = (key, p) => { writer.set(key, new Set([p])); ever.set(key, (ever.get(key) || new Set()).add(p)); }, back = (key, p) => writer.set(key, new Set([...(ever.get(key) || []), p]));
  try {
    await up(); const skew = () => (env.CLOCKS === "0" || random() < 0.5 ? 0 : Math.round((random() - 0.5) * 1200) * 1000);
    for (const name of ["Ada", "Ben", "Cleo"]) await person(name, skew());
    if (random() < 0.3) await tab(people[0]);
    say(people.map((p) => `${p.name}${p.pages.length > 1 ? " (two tabs)" : ""} clock ${p.skew / 1000} s`).join(", "));
    for (let step = 0, steps = +env.STEPS || 30; step < steps; step++) {
      const p = people[n(3)], page = p.pages[n(p.pages.length)], k = random(), who = p.name + (p.pages.length > 1 ? " tab " + p.pages.indexOf(page) : "");
      if (k < 0.2 || step < 4) {
        const text = `${p.name[0]}${++count}`; say(who, "adds", text); task.set(text, text); for (const key of [text, text + " there", text + " done"]) wrote(key, p);
        await page.fill("#new", text); await page.press("#new", "Enter");
      } else if (k < 0.7) {
        const list = await rows(page); if (!list.length) continue;
        const what = k < 0.4 ? "tick" : k < 0.6 ? "edit" : "remove", text = what === "edit" ? `${p.name[0]}${++count}` : "", row = await page.evaluate(act, [what, n(list.length), text]); if (!row) continue;
        const t = task.get(row[0]); say(who, what, row[0], text); if (!t) throw new Wrong(`a text that nobody wrote: ${row[0]}`);
        if (what === "tick") put(ticks, t, p.name, !row[1]), wrote(t + " done", p);
        if (what === "remove") put(gone, t, p.name, true), wrote(t + " there", p);
        if (what === "edit") task.set(text, t), parent.add(row[0]), wrote(text, p);
      } else if (k < 0.8 && undo) {
        // Undo when all is calm: then it is clear whose it is, what it takes back
        for (const q of people) q.on = true; if (!isUp) await up();
        const before = await calm("before undo"), id = random() < 0.7 ? "#undo" : "#redo"; if (!(await page.isEnabled(id))) continue;
        await page.click(id); await wait(30); const after = await rows(page), was = new Map(before.map(([x, d]) => [task.get(x), [x, d]])), is = new Map(after.map(([x, d]) => [task.get(x), [x, d]])), changed = [];
        for (const t of new Set([...was.keys(), ...is.keys()])) {
          const a = was.get(t), b = is.get(t);
          if (!a !== !b) changed.push([t + " there", `${t} is ${b ? "there again" : "gone"}`]);
          else { if (a[0] !== b[0]) changed.push([a[0], `${a[0]} is ${b[0]}`, b[0]]); if (a[1] !== b[1]) changed.push([t + " done", `${b[0]} is ${b[1] ? "" : "not "}done`]); }
        }
        say(who, id, changed.map((c) => c[1]).join(", ") || "nothing"); if (!changed.length && same(before.map((r) => r[0]), after.map((r) => r[0]))) empty.push(seed);
        const other = changed.find(([key]) => !writer.get(key)?.has(p)); if (other) throw new Wrong(`${id} by ${p.name}: ${other[1]}, but ${[...(writer.get(other[0]) || [])].map((x) => x.name)} did that`);
        for (const [key, , now] of changed) back(now ?? key, p); await calm("after undo");
      } else if (k < 0.86) { p.on ? (say(p.name, "has no connection"), cut(p)) : (say(p.name, "has a connection again"), (p.on = true)); }
      else if (k < 0.92) { isUp ? (say("the server is killed"), await down()) : (say("the server starts"), await up()); }
      else if (k < 0.97) { say(who, "loads the page again"); await page.reload(); await page.waitForSelector("#new", { state: "attached" }); }
      else { say(who, "closes the page and opens it again"); p.pages.splice(p.pages.indexOf(page), 1); await page.close(); await tab(p); }
      if (random() < 0.4) await wait(n(200));
    }
    say("in the end all have a connection"); for (const p of people) p.on = true; if (!isUp) await up();
    const end = await calm("in the end"), seen = new Set();
    for (const [text, done] of end) {
      const t = task.get(text); if (!t) throw new Wrong(`a text that nobody wrote: ${text}`); if (seen.has(t)) throw new Wrong(`${t} is there twice`); seen.add(t);
      if (undo) continue;
      if (gone.has(t)) throw new Wrong(`${t} was removed and is there`);
      if (parent.has(text)) throw new Wrong(`${t} has the text ${text}, but somebody has changed that one later`);
      const said = new Set(ticks.get(t)?.values() || [false]); if (!said.has(done)) throw new Wrong(`${text} is ${done ? "" : "not "}done, but nobody left it so`);
    }
    if (!undo) for (const t of new Set(task.values())) if (!gone.has(t) && !seen.has(t)) throw new Wrong(`${t} is lost`);
    for (const p of people.splice(0)) await p.context.close(), p.proxy.close(); await down(); await up(); await person("Dan", 0);
    const later = await calm("a new person after the server started again"); if (!same(later, end)) throw new Wrong(`after the server started again: ${JSON.stringify(later)}, before: ${JSON.stringify(end)}`);
    if (errors.length) throw new Wrong("error on the page: " + errors[0]);
  } catch (e) {
    if (e instanceof Wrong) return [seed, e.message, log, undo]; return [seed, "TEST: " + e.message.split("\n")[0], log, undo];
  } finally {
    for (const p of people) await p.context.close().catch(() => {}), p.proxy.close(); child?.kill("SIGKILL"); rmSync(data, { recursive: true, force: true });
  }
}
let next = +env.SEED || 1; const last = next + programs, empty = [], wrong = [], began = Date.now();
await Promise.all(Array.from({ length: +env.JOBS || 3 }, async () => { while (next < last) { const seed = next++, bad = await world(seed); if (bad) { wrong.push(bad); console.log(`${bad[1].startsWith("TEST") ? "?????" : "WRONG"} seed ${bad[0]}${bad[3] ? " with undo" : ""}: ${bad[1].slice(0, 700)}`); if (env.SHOW) console.log(bad[2].map((l) => "      " + l).join("\n")); } } }));
console.log(`${programs} programs, ${wrong.length} wrong. Undo without any effect: ${empty.length}${empty.length ? ` (seeds ${[...new Set(empty)].slice(0, 9)})` : ""}. ${Math.round((Date.now() - began) / 1000)} s`);
await browser.close(); process.exit();
