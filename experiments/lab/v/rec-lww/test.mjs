import { canon, copy, first, ms, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { replica } from "./lww.js";
import { apply } from "../rec-diff/diff.js"; import { gzipSync } from "node:zlib"; void gzipSync;
let msgs = 0, lost = 0, bytes = 0, longest = 0, kept = 0;
for (let seed = 1; seed <= 1000; seed++) {
  const r = rng(seed), q = rng(seed + 1e5), rnd = () => q(1e6) / 1e6, net = [], peers = []; let id = 0;
  const join = () => { const i = peers.length, inbox = []; net.push(inbox); const p = { s: {} }; p.next = () => "abc"[i] + ++id;
    p.r = replica("abc"[i], (t) => { bytes += t.length; msgs++; net.forEach((box, j) => { if (j !== i) { if (p.lossy !== false && !r(5)) lost++; else box.push(t); } }); }, (state, d) => { apply(p.s, d); must(canon(p.s) === canon(state), "store", seed); }, rnd); peers.push(p); p.r.hello(); return p; };
  const a = join(); a.s = first(r, a.next); a.r.save(copy(a.s)); join();
  for (let step = 0; step < 60; step++) {
    if (step === 30) join(); // late
    const i = r(peers.length), p = peers[i];
    if (r(2)) { if (p.s.rows && p.s.meta) { mutate(p.s, r, p.next); p.r.save(copy(p.s)); } } else if (net[i].length) p.r.receive(net[i].splice(r(net[i].length), 1)[0]); // any order
  }
  for (const p of peers) p.lossy = false;
  for (let k = 0; k < 6; k++) { for (const p of peers) p.r.hello(); for (let n = 0; net.some((b) => b.length); n++) { must(n < 1e5, "never quiet", seed); net.forEach((b, i) => { while (b.length) peers[i].r.receive(b.shift()); }); } }
  const [x, y, z] = peers.map((p) => canon(p.r.state)); must(x === y && y === z, "not equal", seed, "\n" + x, "\n" + y, "\n" + z);
  peers.forEach((p) => must(canon(p.s) === x, "app state", seed)); 
}
console.log(`1000 runs, 3 tabs, one late, any order, ${lost} deliveries lost: all end equal. ${msgs} messages, ${Math.round(bytes / msgs)} bytes each`);
// Changes to different rows and fields must all survive.
for (let seed = 1; seed <= 300; seed++) { const r = rng(seed), box = [[], []], P = [0, 1].map((i) => replica("ab"[i], (t) => box[1 - i].push(t))); P[0].save({ rows: Array.from({ length: 8 }, (_, i) => ({ id: i, x: 0, y: 0 })) }); P[1].hello(); const flush = () => { while (box[0].length || box[1].length) box.forEach((b, i) => b.length && P[i].receive(b.shift())); }; flush(); const want = {};
  for (let k = 0; k < 6; k++) { const i = r(2), n = r(8), s = copy(P[i].state), f = "xy"[i]; s.rows.find((q) => q.id === n)[f] = want[n + f] = k + 1; const m = r(s.rows.length); s.rows.push(...s.rows.splice(m, 1)); P[i].save(s); }
  flush(); if (Object.entries(want).every(([k, v]) => P[0].state.rows.find((q) => q.id === +k[0])[k[1]] === v) && canon(P[0].state) === canon(P[1].state)) kept++; }
console.log(`different fields at the same time, rows moved meanwhile: nothing lost in ${kept} of 300`);
const s = { rows: [] }, p = replica("a", () => {}); for (let i = 0; i < 1000; i++) { s.rows = [...s.rows, { id: i }]; p.save(s); } let text; const o = replica("b", (t) => (text = t)); o.save({ rows: Array.from({ length: 1000 }, (_, i) => row(i)) }); for (const e of JSON.parse(text).e) if (typeof e[4] === "string") longest = Math.max(longest, e[4].length);
const big = copy(o.state); let i = 0; console.log("1,000 rows: whole state as message", Math.round(text.length / 1000), "kB, JSON", Math.round(JSON.stringify(big).length / 1000), "kB, longest order key", longest, "| save one edit, ms", ms(() => { big.rows = big.rows.map((q, j) => (j === 500 ? { ...q, n: ++i } : q)); o.save(big); }, 21));
{ const box = [[], []], P = [0, 1].map((i) => replica("ab"[i], (t) => box[1 - i].push(t))); P[0].save({ rows: [{ id: 1, t: "x" }] }); P[1].hello(); const flush = () => { while (box[0].length || box[1].length) box.forEach((b, i) => b.length && P[i].receive(b.shift())); }; flush(); P[0].save({ rows: [] }); P[1].save({ rows: [{ id: 1, t: "long text I just typed" }] }); flush(); console.log("one deletes the row, one edits it:", JSON.stringify(P[1].state)); }
console.log("size:", await size(`export * from "./v/rec-lww/lww.js"`), "with diff, with apply for the store", await size(`export * from "./v/rec-lww/lww.js"; export { apply } from "./v/rec-diff/diff.js"`));
