import { store, watch } from "./lib.js";
const tick = () => new Promise((d) => setTimeout(d));
let runs = 0, draws = 0;
class Cart { items = [{ price: 2, n: 1 }, { price: 3, n: 2 }]; note = ""; _rate = 1; get total() { runs++; return this.items.reduce((a, i) => a + i.price * i.n, 0) * this._rate; } get big() { return this.total > 10; } set rate(v) { this._rate = v; } }
const c = store(new Cart()); let seen;
watch(() => { draws++; seen = `${c.total} ${c.total} ${c.big}`; });
console.log(seen, { runs, draws }, "one run for three reads");
c.note = "x"; await tick(); console.log("unread key", { runs, draws });
c.items[0].price = 4; await tick(); console.log(seen, { runs, draws });
c.rate = 2; await tick(); console.log(seen, { runs, draws }, "a setter works");
let bigDraws = 0; watch(() => { bigDraws++; c.big; }); c.items[0].price = 5; await tick(); console.log("view of big only, total changed, big did not:", { bigDraws });
try { c.total = 1; console.log("write to a getter: silent"); } catch (e) { console.log("write to a getter:", e.message); }
const r = store({ items: [1], get total() { return this.items.length; } }); console.log("JSON holds computed values:", JSON.stringify(r));
const d = { ...r }; console.log("a spread copy is plain:", Object.getOwnPropertyDescriptor(d, "total"));
runs = 0; const cold = store(new Cart()); cold.total; cold.total; console.log("read outside a view, never read inside:", runs, "runs for 2 reads");
