// "Duplicate" button: a copy of an item goes back into the list
import { json, store } from "jods";
const s = store({ items: [{ id: 1, name: "a", tags: ["x"] }] });
s.items.push({ ...json(s.items[0]), id: 2 });
try { s.items[1].name = "b"; s.items[1].tags.push("y"); console.log(JSON.stringify(s)); } catch (e) { console.log("BROKEN:", e.message, JSON.stringify(s)); }
