// A class with a private field as the store, and as a value
import { store } from "jods";
class Cart { #n = 1; items = []; get size() { return this.#n; } add() { this.items.push(1); } }
for (const [name, get] of [["as the store", () => store(new Cart())], ["inside", () => store({ c: new Cart() }).c]]) try { const c = get(); c.add(); console.log(name, "items", c.items.length, "size", c.size); } catch (e) { console.log(name, "BROKEN:", e.message); }
