// Runs in a separate Node process against the built package.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [entry, selected] = process.argv.slice(2);
const require = createRequire(resolve("package.json"));
const local = (file) => import(pathToFileURL(resolve("dist", file)).href);

let d;
// Passed by the test so TypeScript does not resolve the package's own exports here.
const packageName = process.argv[4];
if (entry === "condition" || entry === "production-package") d = await import(packageName);
else if (entry === "condition-cjs") d = require(packageName);
else if (entry.endsWith(".cjs")) d = require(resolve("dist", entry));
else d = await local(entry);

const suffix = entry.endsWith(".cjs") || entry === "condition-cjs" ? ".cjs" : ".js";
const load = async (name) =>
  suffix === ".cjs" ? require(resolve("dist", name + suffix)) : local(name + suffix);
const { history } = await load("history");
const { persist } = await load("persist");
const { sync } = await load("sync");

const warnings = [];
console.warn = (...args) => warnings.push(args.map(String).join(" "));

const cases = {
  capturedArray: () => {
    const s = d.store({ rows: [{ n: 1 }] });
    d.onUpdate(s, () => { void s.rows; });
    s.rows[0].n = 2;
    s.rows[0].n = 3;
  },
  capturedObject: () => {
    const s = d.store({ user: { name: "A" } });
    s.subscribe(() => { void s.user; });
    s.user.name = "B";
    s.user.name = "C";
  },
  shallowSpread: () => {
    const s = d.store({ obj: { deep: { x: 1 } } });
    d.onUpdate(s, () => { void ({ ...s.obj }); });
    s.obj.deep.x = 2;
    s.obj.deep.x = 3;
  },
  objectKeys: () => {
    const s = d.store({ map: { a: 1 } });
    d.onUpdate(s, () => { void Object.keys(s.map); });
    s.map.a = 2;
    s.map.a = 3;
  },
  nestedStore: () => {
    const inner = d.store({ v: 1 });
    const outer = d.store({ inner });
    d.onUpdate(outer, () => { void outer.inner; });
    inner.v = 2;
    inner.v = 3;
  },
  movedOnly: () => {
    const s = d.store({ items: [1, 2, 3] });
    const items = d.computed(() => s.items);
    let runs = 0;
    d.onUpdate(s, () => { void items(); runs++; });
    s.items.reverse();
    s.items.reverse();
    assert.equal(runs, 3);
  },
  fineGrained: () => {
    const s = d.store({ user: { name: "A", age: 1 } });
    let runs = 0;
    d.onUpdate(s, () => { void s.user.name; runs++; });
    s.user.age = 2;
    assert.equal(runs, 2);
  },
  dynamicBranch: () => {
    const s = d.store({ flag: true, a: { x: 1, y: 1 }, b: { y: 1 } });
    let runs = 0;
    d.onUpdate(s, () => { void (s.flag ? s.a.x : s.b.y); runs++; });
    s.a.y = 20;
    assert.equal(runs, 2);
  },
  emptyObject: () => {
    const s = d.store({ user: {} });
    let runs = 0;
    d.onUpdate(s, () => { void JSON.stringify(s.user); runs++; });
    s.user.a = 1;
    assert.equal(runs, 2);
  },
  history: () => {
    const app = d.store({ user: { name: "A" }, rows: [{ n: 1 }] });
    const appHistory = history(app);
    app.user.name = "B";
    app.rows[0].n = 2;
    assert.equal(appHistory.canUndo, true);
    appHistory.destroy();
  },
  persist: async () => {
    const s = d.store({ user: { name: "A" }, rows: [{ n: 1 }] });
    const data = new Map();
    let saves = 0;
    const stop = await persist(
      {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => { saves++; data.set(key, value); },
        removeItem: (key) => { data.delete(key); },
      },
      s,
      { key: "migration-hint", debounce: 0 }
    );
    const before = saves;
    s.user.name = "B";
    s.rows[0].n = 2;
    await new Promise((done) => setTimeout(done, 30));
    stop();
    assert.ok(saves > before, "persist() saved the changes");
  },
  sync: async () => {
    const s = d.store({ user: { name: "A" }, rows: [{ n: 1 }] });
    const sent = [];
    const socket = {
      readyState: 1,
      send: (message) => sent.push(message),
      addEventListener() {},
      removeEventListener() {},
    };
    const stop = sync(socket, s, { throttleMs: 0 });
    const before = sent.length;
    s.user.name = "B";
    s.rows[0].n = 2;
    await new Promise((done) => setTimeout(done, 30));
    stop();
    assert.ok(sent.length > before, "sync() sent the changes");
  },
};

const results = {};
for (const name of selected.split(",")) {
  warnings.length = 0;
  await cases[name]();
  results[name] = warnings.slice();
}

// Identify which entry was loaded, after all cases have run.
warnings.length = 0;
d.store([]);
process.stdout.write(JSON.stringify({ results, entryWarnings: warnings }));
process.exit(0);
