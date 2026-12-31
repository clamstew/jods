// filter() and undo, and a subscriber that writes the time, with 6.2.3 and two tabs. Each tab is a jsdom window of its own with one storage
import { createRequire } from "node:module";
const root = "/tmp/claude-0/s/136392346579/scratchpad/seven/";
const { JSDOM } = createRequire(root + "r3/package.json")("jsdom");
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" });
const p = root + "n623/package/dist/";
globalThis.document = dom.window.document;
// one page, but two "tabs": each has its own listeners. storage events go to the other one
const tabs = []; let me;
const data = new Map();
const storage = (t) => ({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { const old = data.get(k) ?? null; if (old === v) return; data.set(k, v); for (const o of tabs) if (o !== t) o.news.push({ type: "storage", key: k, newValue: v, oldValue: old, storageArea: o.storage }); }, removeItem: (k) => data.delete(k), get length() { return data.size; }, key: (i) => [...data.keys()][i] });
globalThis.window = globalThis;
Object.defineProperty(globalThis, "localStorage", { get: () => me.storage, configurable: true });
globalThis.addEventListener = (type, fn) => me.on.push([type, fn]); globalThis.removeEventListener = () => {};
const { store, json, onUpdate } = await import(p + "index.js");
const { history } = await import(p + "history.js");
const { persist } = await import(p + "persist-local.js");
const real = setTimeout; globalThis.setTimeout = (fn, ms) => { const who = me; return real(() => as(who, fn), ms); };
const tick = (ms = 5) => new Promise((r) => real(r, ms));
const as = (t, fn) => { const was = me; me = t; try { return fn(); } finally { me = was; } };
const tab = (start) => { const t = { on: [], news: [] }; t.storage = storage(t); tabs.push(t); as(t, () => { t.s = store(start()); t.h = history(t.s); persist(t.s, "app"); }); me = t; return t; };
const hear = async () => { await tick(250); let n = 0; while (tabs.some((t) => t.news.length) && n++ < 20) { for (const t of tabs) for (const e of t.news.splice(0)) as(t, () => t.on.forEach(([type, fn]) => type === "storage" && fn(e))); await tick(250); } return n; };
const row = (id) => ({ id, t: "row " + id });
{
  const start = () => ({ rows: [row(1), row(2)] }), a = tab(start), b = tab(start);
  a.s.rows = a.s.rows.filter((r) => r.id !== 1); await hear();
  b.s.rows.push(row(3)); await hear();
  console.log("both", JSON.stringify(json(a.s)), JSON.stringify(json(b.s)));
  a.h.undo(); await hear();
  console.log("after undo in a", JSON.stringify(json(a.s)), JSON.stringify(json(b.s)));
}
data.clear(); tabs.length = 0;
{
  const start = () => ({ n: 0, at: 0 }), a = tab(start), b = tab(start); let time = 0;
  for (const t of [a, b]) onUpdate(t.s, () => { json(t.s); if (time < 1e4) t.s.at = ++time; });
  a.s.n = 1; const rounds = await hear();
  console.log("rounds", rounds, json(a.s), json(b.s));
}
process.exit();
