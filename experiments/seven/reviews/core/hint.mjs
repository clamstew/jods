import { store, onUpdate, flush, turn } from "./lib.mjs";
const s = store({ n: 0, log: [] });
onUpdate(s, () => { s.n; s.n = s.n + 1; });
s.n = 5; flush(); await turn();
console.log("n", s.n);
