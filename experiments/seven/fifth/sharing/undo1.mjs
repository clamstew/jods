import { jods, small, history, store, flush, json } from "./world.mjs";
globalThis.document = {}; const map = new Map(); const ls = []; const mk = () => ({ getItem: (k) => map.get(k) ?? null, setItem(k, v) { map.set(k, v); }, removeItem: (k) => map.delete(k) });
const on = []; let cur; globalThis.addEventListener = (t, f) => cur.push([t, f]); globalThis.removeEventListener = () => {};
const tab = (order) => { const win = cur = []; const st = mk(), s = store({ tasks: [{ id: 1, title: "one" }] }); let h; if (order === "history first") { h = history(s); small.persist(s, "k", st); } else { small.persist(s, "k", st); h = history(s); } return { s, h, hear: () => { for (const [t, f] of win) if (t === "storage") f({ type: "storage", key: "k", storageArea: st }); flush(); } }; };
for (const order of ["history first", "persist first"]) for (const two of [false, true]) for (const event of [false, true]) {
  map.clear(); const a = tab(order), b = two ? tab(order) : undefined;
  const l = json(a.s.tasks); l[0].title = "two"; a.s.tasks = l; flush(); if (event) b?.hear(); if (event) a.hear();
  a.h.undo(); flush(); b?.hear();
  console.log(order, two ? "two tabs" : "one tab", event, "| a", a.s.tasks[0].title, "| b", b?.s.tasks[0].title, "| saved", JSON.parse(map.get("k")).tasks[0].title);
}
process.exit();
