import { store, flush, history } from "./lib.mjs"; console.warn = () => {};
const t = (name, right, fn) => { const x = JSON.stringify(fn()); console.log(x === JSON.stringify(right) ? "ok   " : "WRONG", name, x, "right", JSON.stringify(right)); };
t("one object at two places, a date in it replaced by one of the same time", 0, () => { const s = store({ d: new Date(5) }), h = history(s); s.d = new Date(5); flush(); return h.length; });
t("row taken out of a list and back, changed while out and back again", 0, () => { const s = store({ l: [{ a: 1 }, { a: 2 }] }), h = history(s); const r = s.l[0]; s.l.splice(0, 1); r.a = 9; r.a = 1; s.l.unshift(r); flush(); return h.length; });
