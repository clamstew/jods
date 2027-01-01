// runs one list of turns (each a list of ops) with one reader and says if it is stale; shrinks it
import { store, onUpdate, flush, computed } from "./lib.mjs";
import { flags, fresh, canon } from "./ops.mjs";
const tr = (f, R) => { try { f(R); } catch {} };
export function stale(turns, x, n) {
  const mk = (w) => [fresh(), fresh(1), fresh(2)].slice(0, n).map(w);
  const M = mk((v) => v), S = mk(store); let last; const f = x.f;
  const off = onUpdate(S[x.w], x.comp ? (() => { const c = computed(() => f(S)); return () => { last = c(); }; })() : () => { last = f(S); });
  for (const t of turns) { for (const op of t) { flags.thaw = true; tr(op.f, M); flags.thaw = false; tr(op.f, S); } flush(); if (last !== f(M)) { off(); return { last, right: f(M), M: canon(M), S: canon(S) }; } }
  off();
}
export function shrink(turns, x, n) {
  turns = turns.map((t) => [...t]); if (!stale(turns, x, n)) return console.log("not seen again");
  for (let again = 1; again; ) { again = 0;
    for (let i = turns.length - 1; i >= 0; i--) { for (let j = turns[i].length - 1; j >= 0; j--) { const u = turns.map((t) => [...t]); u[i].splice(j, 1); if (!u[i].length) u.splice(i, 1); if (stale(u, x, n)) { turns = u; again = 1; if (!turns[i]) break; } } }
    for (let i = turns.length - 2; i >= 0; i--) { const u = turns.map((t) => [...t]); u[i] = [...u[i], ...u[i + 1]]; u.splice(i + 1, 1); if (stale(u, x, n)) { turns = u; again = 1; } } }
  console.log("SHRUNK reader", x.comp ? "computed" : "", x.s, "on root", x.w, "\n   " + turns.map((t) => t.map((o) => o.s).join(" ; ")).join("\n   FLUSH\n   "), "\n ", stale(turns, x, n));
}
