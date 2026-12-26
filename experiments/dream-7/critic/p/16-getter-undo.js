// A getter in a store, with undo
import { store } from "jods";
import { history } from "jods/history";
const s = store({ get full() { return this.first + " " + this.last; }, first: "Ann", last: "Lee", notes: "" });
const h = history(s);
s.first = "Bob"; s.notes = "typed"; await Promise.resolve();
try { h.undo(); if (s.first !== "Ann") h.undo(); } catch (e) { console.log("undo threw:", e.message); }
console.log("after undo:", JSON.stringify([s.full, s.first, s.notes]));
if (s.notes) h.undo(), console.log("after one more:", JSON.stringify([s.full, s.first, s.notes]));
