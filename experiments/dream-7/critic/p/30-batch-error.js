// batch() with something that is not a store, and an item in the place of the store
import { store } from "jods";
import { batch } from "jods/batch";
const s = store({ items: [{ n: 1 }] });
for (const [name, x] of [["an item", s.items[0]], ["nothing", undefined]]) try { batch(x, () => s.items[0].n++); console.log(name + ": no error"); } catch (e) { console.log(name + ":", e.name); }
try { s.x = 1; const c = s; c.total = 5; console.log("ok"); } catch (e) { console.log(e.name); }
