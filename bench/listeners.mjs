// node bench/listeners.mjs <folder with dist>: microseconds for one write, 1,000 rows, with somebody who reads everything
import { pathToFileURL } from "node:url";
const d = pathToFileURL(process.argv[2] + "/dist/"); const { store, json, onUpdate, flush } = await import(d + "index.js"); const { history } = await import(d + "history.js"); const { persist, sync } = await import(d + "live.js"); const { persist: small } = await import(d + "persist.js").catch(() => ({}));
globalThis.document ??= {}; // on a server nothing is saved
const out = {}; let sink = 0; const n = 1000;
const time = (name, fn, k = 10, rounds = 31) => { const ts = []; for (let r = 0; r < rounds; r++) { const t = performance.now(); for (let i = 0; i < k; i++) fn(i + r * k + 1); ts.push((performance.now() - t) * 1e3 / k); } ts.sort((a, b) => a - b); out[name] = ts[rounds >> 1]; };
const make = () => store({ count: 0, rows: Array.from({ length: n }, (_, id) => ({ id, text: "row " + id, done: false })) });
const both = (name, wire) => { let s = make(); wire(s); time(name + ": a counter", (i) => { s.count = i; flush(); }); s = make(); wire(s); time(name + ": one row", (i) => { s.rows[7].text = "row " + i; flush(); }); };
both("nobody", () => {});
both("onUpdate, json(s)", (s) => onUpdate(s, () => { sink += json(s).count; }));
both("onUpdate, JSON.stringify(json(s))", (s) => onUpdate(s, () => { sink += JSON.stringify(json(s)).length; }));
both("onUpdate, JSON.stringify(s)", (s) => onUpdate(s, () => { sink += JSON.stringify(s).length; }));
const m = new Map(), mem = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; globalThis.localStorage = mem;
if (small) both("persist() of jods/persist", (s) => small(s, "b" + Math.random()));
both("persist() of jods/live", (s) => persist(s, "a" + Math.random()));
both("jods/history", (s) => history(s));
both("sync() of jods/live, no server there", (s) => sync(s, () => ({ send() {}, addEventListener() {}, readyState: 0 })));
console.log(JSON.stringify(out)); process.exit(0);
