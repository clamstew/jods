// Date, Map, class instance, a store in a store, one object in two places, with undo
import { json, store } from "jods";
import { history } from "jods/history";
const log = (n, v) => console.log(n + ":", typeof v === "string" ? v : JSON.stringify(v)), wait = () => new Promise((r) => setTimeout(r));
{ const s = store({ day: new Date(0), tags: new Map([["a", 1]]) }), h = history(s); s.day = new Date(864e5); await wait(); h.undo(); log("date after undo", String(s.day instanceof Date && +s.day)); s.tags = new Map([["b", 2]]); await wait(); log("a new Map is an undo step", String(h.canUndo)); log("json of a date", json(s).day instanceof Date ? "Date" : typeof json(s).day); }
{ const inner = store({ n: 1 }), s = store({ inner }), h = history(s); inner.n = 2; await wait(); log("write in the inner store, undo of the outer", String(h.canUndo)); h.undo(); log("inner after undo", inner.n); }
{ const s = store({ list: [{ id: 1, t: "a" }], picked: null }), h = history(s); s.picked = s.list[0]; await wait(); s.picked.t = "b"; await wait(); h.undo(); s.list[0].t = "c"; log("one object in two places, after undo", s.picked.t === s.list[0].t ? "still one" : "two objects"); }
{ const s = store({ list: [{ id: 1, t: "a" }] }), h = history(s), row = s.list[0]; s.list[0].t = "b"; await wait(); h.undo(); row.t = "kept in a variable"; log("write to a row that was taken before the undo", s.list[0].t); }
{ const s = store({ a: { x: 1 } }), h = history(s); s.a = null; await wait(); s.a = { x: 2 }; await wait(); h.undo(); h.undo(); log("null and back", s.a); }
