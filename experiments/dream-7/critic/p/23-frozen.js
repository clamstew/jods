// Data that is frozen: a constant of the app, or an answer of a library that freezes (Immer, RTK)
import { store } from "jods";
const START = Object.freeze({ user: { name: "Ann" }, n: 1 });
try { const s = store(START); s.user.name = "Bob"; console.log("frozen start value:", JSON.stringify(s)); } catch (e) { console.log("BROKEN start:", e.message); }
try { const s = store({ items: [] }); s.items = Object.freeze([{ done: false }]); s.items[0].done = true; console.log("frozen list, item changed:", JSON.stringify(s)); } catch (e) { console.log("BROKEN list:", e.message); }
