// A store with a method, saved. The second visit
import { store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ items: [], add(x) { this.items.push(x); } });
persist(s, "m");
try { s.add("milk"); console.log("added:", JSON.stringify(s.items)); } catch (e) { console.log("BROKEN:", e.message); }
if (!sessionStorage.n) { sessionStorage.n = 1; setTimeout(() => location.reload(), 250); }
/*play
await sleep(900);
*/
