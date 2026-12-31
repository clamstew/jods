import { store, onUpdate, flush, turn, json, computed, batch, six, history } from "./lib.mjs";
const T = (name, fn) => { try { const r = fn(); console.log(name.padEnd(58), "→", typeof r === "string" ? r : JSON.stringify(r)); } catch (e) { console.log(name.padEnd(58), "→ THROWS", e.constructor.name, e.message.slice(0, 160)); } };
T("stop after inner store was put into outer", () => {
  const inner = store({ n: 0 }); let runs = 0;
  const stop = onUpdate(inner, () => { inner.n; runs++; });
  const outer = store({ inner: null }); outer.inner = inner; flush();
  const before = runs; stop(); inner.n = 1; flush(); return { before, after: runs };
});
T("stop itself, then writes what it read", () => {
  const s = store({ queue: [1, 2, 3] }); const got = [];
  const stop = onUpdate(s, () => { if (s.queue.length > 3) { stop(); got.push(s.queue.shift()); } });
  s.queue.push(4, 5, 6); flush(); return { got, queue: json(s).queue };
});
T("root frozen", () => { const s = store(Object.freeze({ n: 0 })); s.n = 1; return s.n; });
T("nested frozen read", () => { const s = store({ cfg: Object.freeze({ a: { b: 1 }, l: [1] }) }); return [s.cfg.a.b, s.cfg.l[0]]; });
T("nested frozen list read", () => { const s = store({ rows: Object.freeze([{ b: 1 }]) }); return [s.rows[0].b, s.rows.map((r) => r.b)]; });
T("nested frozen json", () => { const s = store({ cfg: Object.freeze({ a: { b: 1 } }) }); return json(s); });
T("replace nested frozen", () => { const s = store({ cfg: Object.freeze({ a: { b: 1 } }) }); s.cfg = { a: { b: 2 } }; return json(s); });
T("class instance as root", () => { class C { items = [1]; get total() { return this.items.length; } add(x) { this.items.push(x); } } const s = store(new C()); s.add(2); return [s.items, s.total]; });
T("defineProperty on store", () => { const s = store({ n: 0 }); let seen; onUpdate(s, () => { seen = s.x; }); Object.defineProperty(s, "x", { value: 5, writable: true, enumerable: true, configurable: true }); flush(); return [seen, s.x]; });
T("defineProperty json", () => { const s = store({ n: 0 }); json(s); Object.defineProperty(s, "n", { value: 5, writable: true, enumerable: true, configurable: true }); return json(s); });
T("pop() then write", () => { const s = store({ a: [{ n: 1 }], b: [] }); let seen; onUpdate(s, () => { seen = s.b[0]?.n; }); const x = s.a.pop(); s.b.push(x); flush(); x.n = 9; flush(); return [seen, s.b[0].n]; });
T("splice() then write", () => { const s = store({ a: [{ n: 1 }], b: [] }); let seen; onUpdate(s, () => { seen = s.b[0]?.n; }); const [x] = s.a.splice(0, 1); s.b.push(x); flush(); x.n = 9; flush(); return [seen, s.b[0].n]; });
T("indexOf(raw object)", () => { const x = { n: 1 }; const s = store({ a: [x] }); return [s.a.indexOf(x), s.a.includes(x), s.a.indexOf(s.a[0])]; });
T("indexOf(popped object)", () => { const s = store({ a: [{ n: 1 }] }); const x = s.a.pop(); s.a.push(x); return [s.a.indexOf(x), s.a.includes(x)]; });
T("__proto__ via assign", () => { const s = store({ a: {} }); Object.assign(s.a, JSON.parse('{"__proto__": {"x": 1}, "y": 2}')); return [json(s), Object.keys(s.a), s.a.x, Object.getPrototypeOf(s.a) === Object.prototype]; });
T("structuredClone", () => { const s = store({ a: { n: 1 } }); return structuredClone(s); });
T("structuredClone nested", () => { const s = store({ a: { n: 1 } }); return structuredClone(s.a); });
T("Object.create(store)", () => { const s = store({ n: 1, a: { m: 1 } }); const o = Object.create(s); o.k = 1; const t = store({ o: null }); t.o = o; return json(t); });
