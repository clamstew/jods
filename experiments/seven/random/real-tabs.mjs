// node real-tabs.mjs [rounds] [tabs] [changes of each tab] [longest pause between two, ms]
// Real tabs of a real browser write into the same list at the same moment. Everybody changes only rows of their own, so it is
// known what has to be there in the end: in each tab, and in one that is opened then. Needs `pnpm build`.
// DIST=<folder>: another build, for example of 6.2.1, which loses rows here. LIVE=1: persist() of jods/live even if that build still has persist.
// BROWSER=firefox or webkit: see ../browser.mjs
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "../browser.mjs";

const given = process.argv.slice(2).map(Number), [rounds, tabs, count, pause] = [5, 4, 60, 10].map((n, i) => given[i] || n), dist = process.env.DIST ? pathToFileURL(resolve(process.env.DIST) + "/") : new URL("../../../dist/", import.meta.url);
const from = process.env.LIVE || existsSync(new URL("live.js", dist)) ? "live" : existsSync(new URL("persist-local.js", dist)) ? "persist-local" : "persist"; // persist-local: jods 6
const page = `<!doctype html><title>tab</title><script type="module">
import { json, store } from "/index.js";
import { persist } from "/${from}.js";
const me = location.hash.slice(1), app = store({ list: [] }), pick = list => list[Math.floor(Math.random() * list.length)], added = [], removed = [], last = {};
persist(app, "app");
const step = i => {
  const what = Math.random(), row = pick(app.list.filter(row => row.by === me));
  if (what < 0.5 || !row) {
    const id = me + i;
    app.list.splice(Math.floor(Math.random() * (app.list.length + 1)), 0, { id, by: me, text: "", n: 0 });
    added.push(id);
    last[id] = [0, ""];
  } else if (what < 0.8) {
    row.n++;
    row.text = me + i;
    last[row.id] = [row.n, row.text];
  } else {
    app.list.splice(app.list.indexOf(row), 1);
    removed.push(row.id);
  }
};
window.run = async (count, pause) => {
  for (let i = 0; i < count; i++) {
    step(i);
    await new Promise(done => setTimeout(done, Math.random() * pause));
  }
};
window.look = () => ({ app: JSON.stringify(json(app)), added, removed, last });
</script>`;
const server = createServer((ask, answer) => {
  const file = new URL("." + ask.url.split("?")[0], dist);
  if (ask.url === "/") answer.setHeader("content-type", "text/html").end(page);
  else if (existsSync(file)) answer.setHeader("content-type", "text/javascript").end(readFileSync(file));
  else answer.writeHead(404).end();
}).listen(0);
const url = `http://localhost:${server.address().port}/#`, browser = await launch(), wait = (ms) => new Promise((done) => setTimeout(done, ms));
let bad = 0;
for (let round = 0; round < rounds; round++) {
  const context = await browser.newContext(), wrong = [];
  const open = async (name) => {
    const tab = await context.newPage();
    tab.on("pageerror", (error) => wrong.push(error.message));
    await tab.goto(url + name);
    await tab.waitForFunction(() => window.run);
    return tab;
  };
  const all = [];
  for (let i = 0; i < tabs; i++) all.push(await open("abcdefgh"[i]));
  await Promise.all(all.map((tab) => tab.evaluate(([n, ms]) => window.run(n, ms), [count, pause])));
  await wait(500);
  const seen = await Promise.all(all.map((tab) => tab.evaluate(() => window.look()))), { app } = await (await open("z")).evaluate(() => window.look()), rows = new Map(JSON.parse(app).list.map((row) => [row.id, row]));
  if (JSON.parse(app).list.length !== rows.size) wrong.push("a row is there twice");
  seen.forEach((tab, i) => {
    if (tab.app !== app) wrong.push(`tab ${i} shows something else`);
    for (const id of tab.removed) if (rows.has(id)) wrong.push(id + " is back");
    for (const id of tab.added.filter((x) => !tab.removed.includes(x))) {
      const row = rows.get(id), [n, text] = tab.last[id];
      if (!row) wrong.push(id + " is lost");
      else if (row.n !== n || row.text !== text) wrong.push(`${id} has ${row.n} ${row.text}, and not ${n} ${text}`);
    }
  });
  if (wrong.length) console.log("round", round, wrong.slice(0, 5).join("; "), bad++ ? "" : "");
  if (round === 0) console.log(`${browser.browserType().name()} ${browser.version()}, ${rows.size} rows after the first round`);
  await context.close();
}
console.log(`${rounds} rounds with ${tabs} tabs, ${rounds * tabs * count} changes, up to ${pause} ms between two of a tab: ${bad ? bad + " wrong" : "all right"}`);
await browser.close();
server.close();
process.exitCode = bad ? 1 : 0;
