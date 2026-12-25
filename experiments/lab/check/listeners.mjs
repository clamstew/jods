// node listeners.mjs <folder with dist>: microseconds for one write, 1,000 rows, with somebody who reads everything
import { pathToFileURL } from "node:url";
const d = pathToFileURL(process.argv[2] + "/dist/"); const { store, json, onUpdate, computed } = await import(d + "index.js"); const { persist } = await import(d + "persist.js"); const { persist: local } = await import(d + "persist-local.js"); const { history } = await import(d + "history.js"); const { sync } = await import(d + "sync.js");
const out = {}; let sink = 0; const n = 1000;
const time = (name, fn, k = 10, rounds = 31) => { const ts = []; for (let r = 0; r < rounds; r++) { const t = performance.now(); for (let i = 0; i < k; i++) fn(i + r * k + 1); ts.push((performance.now() - t) * 1e3 / k); } ts.sort((a, b) => a - b); out[name] = ts[rounds >> 1]; };
const make = () => store({ count: 0, rows: Array.from({ length: n }, (_, id) => ({ id, text: "row " + id, done: false })) });
const both = (name, wire) => { let s = make(); wire(s); time(name + ": a counter", (i) => { s.count = i; }); s = make(); wire(s); time(name + ": one row", (i) => { s.rows[7].id = i; }); };
both("nobody", () => {});
both("subscribe(() => json(s))", (s) => s.subscribe(() => { sink += json(s).count; }));
both("subscribe(state => json(state))", (s) => s.subscribe((st) => { sink += json(st).count; }));
both("onUpdate, json(s)", (s) => onUpdate(s, () => { sink += json(s).count; }));
both("subscribe(() => JSON.stringify(json(s)))", (s) => s.subscribe(() => { sink += JSON.stringify(json(s)).length; }));
both("subscribe(() => JSON.stringify(s))", (s) => s.subscribe(() => { sink += JSON.stringify(s).length; }));
const m = new Map(), mem = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; globalThis.localStorage = mem;
both("jods/persist, saves at once", (s) => persist(mem, s, { key: "a" + Math.random(), debounceMs: 0 }));
both("jods/persist/local, saves at once", (s) => local(s, "b" + Math.random(), { debounceMs: 0 }));
both("jods/history", (s) => history(s));
both("jods/sync", (s) => sync({ send() {}, addEventListener() {}, removeEventListener() {}, readyState: 1 }, s));
console.log(JSON.stringify(out)); process.exit(0);
