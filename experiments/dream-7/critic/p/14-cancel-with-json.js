// Keep a copy with json(), give it back on Cancel, go on
import { json, store } from "jods";
const s = store({ items: [{ id: 1, tags: ["a"] }], name: "x" });
const before = json(s);
s.items[0].tags.push("b"); s.name = "y";
Object.assign(s, before); // cancel
console.log("after cancel:", JSON.stringify(s));
try { s.items[0].tags.push("c"); s.items.push({ id: 2, tags: [] }); s.items[0].id = 7; console.log("goes on:", JSON.stringify(s)); } catch (e) { console.log("BROKEN:", e.message); }
