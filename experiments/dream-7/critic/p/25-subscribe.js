// AGENTS.d.ts: store.subscribe() runs now, and inside of each write
import { onUpdate, store } from "jods";
const s = store({ title: "Hello", n: 0 });
try { s.subscribe(() => console.log("subscribe", s.title)); } catch (e) { console.log("BROKEN:", e.message); }
onUpdate(s, () => { document.title = s.title; });
console.log("document.title:", document.title);
