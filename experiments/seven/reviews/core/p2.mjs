import { store, onUpdate, flush, turn, json, computed, batch, six, history } from "./lib.mjs";
const T = async (name, fn) => { try { const r = await fn(); console.log(name.padEnd(58), "→", typeof r === "string" ? r : JSON.stringify(r)); } catch (e) { console.log(name.padEnd(58), "→ THROWS", e.constructor.name, e.message.slice(0, 160)); } };
await T("history(inner): undo leaves the outer store alone", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); const h = history(cart);
  cart.n = 1; app.page = "b"; await turn(); h.undo(); return json(app);
});
await T("history(inner): redo leaves the outer store alone", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); const h = history(cart);
  cart.n = 1; app.page = "b"; await turn(); h.undo(); app.page = "c"; await turn(); h.redo(); return json(app);
});
await T("two stores in one app store, history of one", async () => {
  const cart = store({ n: 0 }), user = store({ name: "x" }); const app = store({ cart, user }); const h = history(cart);
  cart.n = 1; user.name = "y"; await turn(); h.undo(); return json(app);
});
await T("onUpdate(inner, reads nothing) with outer write", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); let runs = 0; onUpdate(cart, () => { runs++; });
  app.page = "b"; await turn(); return runs;
});
await T("onUpdate(inner, json(inner)) with outer write", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); let runs = 0; onUpdate(cart, () => { json(cart); runs++; });
  app.page = "b"; await turn(); return runs;
});
await T("inner removed from outer: still heard?", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); let runs = 0; onUpdate(app, () => { runs++; });
  app.cart = null; await turn(); const before = runs; cart.n = 5; await turn(); return [before, runs];
});
await T("inner removed from outer, history(outer)", async () => {
  const cart = store({ n: 0 }); const app = store({ cart, page: "a" }); const h = history(app);
  app.cart = null; await turn(); cart.n = 5; await turn(); return [h.length, h.currentIndex];
});
await T("computed from getter in outer", async () => {
  const cart = store({ n: 0, get double() { return this.n * 2; } }); const app = store({ cart }); let seen; onUpdate(app, () => { seen = app.cart.double; });
  cart.n = 4; await turn(); return seen;
});
await T("one object in two stores", async () => {
  const a = store({ rows: [{ n: 1 }] }), b = store({ sel: null }); b.sel = a.rows[0]; let seen; onUpdate(b, () => { seen = b.sel.n; });
  a.rows[0].n = 7; await turn(); return [seen, b.sel.n];
});
await T("one object in two stores: json", async () => {
  const a = store({ rows: [{ n: 1 }] }), b = store({ sel: null }); b.sel = a.rows[0]; json(b); json(b.sel);
  a.rows[0].n = 7; return [json(b), json(b.sel)];
});
await T("one object in two stores: undo", async () => {
  const a = store({ rows: [{ n: 1 }] }), b = store({ sel: null }), h = history(b); b.sel = a.rows[0]; await turn();
  b.sel.n = 7; await turn(); let seen; onUpdate(a, () => { seen = a.rows[0].n; }); h.undo(); await turn(); return [seen, a.rows[0].n, b.sel.n];
});
await T("computed called via map(total)", () => { const s = store({ n: 1 }); const total = computed(() => s.n); return [[1, 2].map(total), total()]; });
await T("computed throws, then ok", async () => { const s = store({ n: 0 }); const c = computed(() => { if (s.n === 1) throw new Error("x"); return s.n; }); let seen = []; onUpdate(s, () => { try { seen.push(c()); } catch (e) { seen.push(e.message); } }); s.n = 1; await turn(); s.n = 2; await turn(); return seen; });
