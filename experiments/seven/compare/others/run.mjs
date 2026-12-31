// node run.mjs [rounds], after `pnpm build` in the root. README.md says what it does and how to read the result
//   --only "jods 7|Lit"   only these
//   --check               only the check, no times
//   --add                 the rounds go on top of those that are there already
//   --jods <folder>       another folder with a build of jods, next to that of this repository. It is "jods 7, other" in the table
//   --also "name|folder|packages"   one more page: its folder, and the folder here with its packages, for example "solid"
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, release } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { apps as all, build, install, tool, work } from "./build.mjs";

const { values: { only, check, add, jods, also = [] }, positionals: [rounds = 11] } = parseArgs({
  allowPositionals: true,
  options: { only: { type: "string" }, check: { type: "boolean" }, add: { type: "boolean" }, jods: { type: "string" }, also: { type: "string", multiple: true } },
});
const here = import.meta.dirname, json = (file, otherwise) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : otherwise);
if (jods) all.splice(1, 0, ["jods 7, other", "jods", "jods-other"]);
all.push(...also.map((page) => page.split("|")));
const apps = only ? only.split("|").map((name) => all.find((app) => app[0] === name) ?? (() => { throw Error(`There is no "${name}"`); })()).concat(all.slice(all.length - also.length)) : all;

install(jods);
const pages = {};
for (const app of new Set(apps)) pages[app[0]] = await build(app);
// The same file as "jods 7" once more: what is different between the two is chance
if (pages["jods 7"]) pages["jods 7, again"] = pages["jods 7"];
const names = Object.keys(pages);

// The two headers give performance.now() its full precision
const style = "#app,x-app{display:block}.on{background:gold}td,x-row>*{padding:2px 8px}x-table{display:table}x-body{display:table-row-group}x-row{display:table-row}x-row>*{display:table-cell}";
const server = createServer(({ url }, answer) => {
  const [, kind, n] = url.split("/"), text = {
    page: () => `<!doctype html><meta charset="utf-8"><title>${names[n]}</title><style>${style}</style><${/jods|Lit/.test(names[n]) ? "x-app></x-app" : 'div id="app"></div'}><script src="/bench/"></script><script type="module" src="/app/${n}"></script>`,
    bench: () => readFileSync(join(here, "in-page.js")),
    app: () => pages[names[n]].script,
  }[kind];
  answer.writeHead(text ? 200 : 404, { "content-type": kind === "page" ? "text/html" : "text/javascript", "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" }).end(text?.());
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const { chromium } = (await tool("playwright-core")).default;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
/** Does something in a new page of this library. */
const open = async (name, work) => {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (error) => errors.push(error));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/page/${names.indexOf(name)}`);
    await page.waitForFunction(() => window.app && document.querySelector("tbody, x-body"));
    const result = await work(page);
    if (errors.length) throw errors[0];
    return result;
  } catch (error) {
    throw Error(`${name}: ${error.message}`);
  } finally {
    await page.close();
  }
};
/** Kilobytes for 1,000 rows after one was changed: of JavaScript, with the data, and of the browser for the elements. */
const memory = async (page) => {
  const session = await page.context().newCDPSession(page);
  const used = async () => {
    for (let i = 0; i < 3; i++) await session.send("HeapProfiler.collectGarbage");
    const { usedSize, embedderHeapUsedSize = 0 } = await session.send("Runtime.getHeapUsage");
    return [usedSize / 1024, embedderHeapUsedSize / 1024];
  };
  const before = await used();
  await page.evaluate(() => bench.thousand());
  return (await used()).map((kB, i) => kB - before[i]);
};

const file = join(work, "rounds.json"), done = add ? json(file, []) : [];
try {
  // A page is checked once, and again when it has changed
  const seen = join(work, "right.json"), right = json(seen, {});
  for (const name of names) {
    const id = createHash("sha256").update(readFileSync(join(here, "in-page.js")) + pages[name].script).digest("hex");
    if (right[id] && !check) continue;
    right[id] = await open(name, (page) => page.evaluate(() => bench.check()));
    console.log(`${name}: right after each of ${right[id]} changes, and every row kept its elements`);
    writeFileSync(seen, JSON.stringify(right));
  }
  for (let round = 0; round < (check ? 0 : rounds); round++) {
    const result = {}, started = Date.now();
    // Each round in another order, each library in a new page
    for (let i = 0; i < names.length; i++) {
      const name = names[(i + done.length * 5) % names.length];
      result[name] = await open(name, (page) => page.evaluate(() => bench.time()));
      // Memory is the same each time
      if (done.length < 3) result[name].kB = await open(name, memory);
    }
    done.push(result);
    writeFileSync(file, JSON.stringify(done));
    console.log(`Round ${done.length}: ${Math.round((Date.now() - started) / 1000)} seconds`);
  }
} finally {
  await browser.close();
  server.close();
}
if (check) process.exit();

// The value in the middle, and between which two the middle half of the rounds is
const at = (values, part) => [...values].sort((a, b) => a - b)[Math.floor(values.length * part)];
const short = (x) => Number(x.toPrecision(3));
const of = (name, get) => done.filter((round) => round[name]).map((round) => get(round[name])).filter((x) => x !== undefined);
const tests = Object.keys(done[0][names[0]]).filter((test) => test !== "kB"), result = {};
for (const name of names) {
  const { minified, gzip, lines } = pages[name], [script, elements] = [0, 1].map((i) => Math.round(at(of(name, ({ kB }) => kB?.[i]), 0.5)));
  result[name] = { ...Object.fromEntries(tests.map((test) => {
    const all = of(name, (round) => round[test][0]);
    return [test, { ms: short(at(all, 0.5)), from: short(at(all, 0.25)), to: short(at(all, 0.75)), script: short(at(of(name, (round) => round[test][1]), 0.5)) }];
  })), minified, gzip, lines, memory: { script, elements } };
}
const table = (get) => console.table(Object.fromEntries(names.map((name) => [name, get(result[name])])));
console.log(`${done.length} rounds. Milliseconds until the page is placed:`);
table((all) => Object.fromEntries(tests.map((test) => [test, all[test].ms])));
console.log("Of these, until the library is done:");
table((all) => Object.fromEntries(tests.map((test) => [test, all[test].script])));
table(({ minified, gzip, lines, memory }) => ({ minified, gzip, "lines of source": lines, "kB of JavaScript": memory.script, "kB of elements": memory.elements }));
if (!only && !also.length && !jods) {
  const versions = Object.fromEntries(all.map(([name, folder, packages]) => [name, packages ? "this branch" : json(join(here, folder, "package.json"), {}).dependencies]));
  writeFileSync(join(here, "results.json"), JSON.stringify({ date: new Date().toISOString().slice(0, 10), machine: { cpu: `${cpus()[0].model}, ${cpus().length} cores`, system: `${process.platform} ${release()}`, chrome: browser.version() }, rounds: done.length, versions, result }, null, 1) + "\n");
}
