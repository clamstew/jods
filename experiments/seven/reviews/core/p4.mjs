import { store, onUpdate, flush, turn, json, computed, batch, six, history } from "./lib.mjs";
const T = async (name, fn) => { try { const r = await fn(); console.log(name.padEnd(58), "→", typeof r === "string" ? r : JSON.stringify(r)); } catch (e) { console.log(name.padEnd(58), "→ THROWS", e.constructor.name, e.message.slice(0, 160)); } };
await T("sibling store, written in turns of its own", async () => {
  const cart = store({ items: [] }), user = store({ name: "x", notes: [] }); const app = store({ cart, user, page: "a" }); const h = history(cart);
  cart.items.push("apple"); await turn(); user.name = "y"; await turn(); user.notes.push("long text"); await turn(); app.page = "b"; await turn(); h.undo(); return json(app);
});
await T("the same and redo", async () => {
  const cart = store({ items: [] }), user = store({ name: "x", notes: [] }); const app = store({ cart, user, page: "a" }); const h = history(cart);
  cart.items.push("apple"); await turn(); h.undo(); await turn(); user.name = "y"; await turn(); user.notes.push("long text"); await turn(); app.page = "b"; await turn(); h.redo(); return json(app);
});
