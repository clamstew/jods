import { canon, copy, first, ms, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { client } from "./client.js"; import { server } from "./server.js"; import { apply } from "../rec-diff/diff.js";
let lost = 0, flick = 0, vanished = 0, edits = 0;
for (let seed = 1; seed <= 1000; seed++) {
  const r = rng(seed), up = [], down = [], C = []; let id = 0, lossy = true; const a0 = first(r, () => ++id), srv = server(copy(a0), seed % 3 ? undefined : (m) => m.i % 4 !== 3, 5 + r(20));
  const drop = () => lossy && !r(5) && ++lost;
  const join = () => { const i = C.length, p = { s: {}, next: () => "abc"[i] + ++id }; down.push([]); p.c = client("abc"[i], (t) => drop() || up.push([i, t]), (st, d) => { apply(p.s, d); must(canon(p.s) === canon(st), "store", seed); }); C.push(p); p.c.ask(); };
  const hear = (k = 0) => { const [i, t] = up.splice(k, 1)[0]; srv.receive(t, (m) => drop() || down[i].push(m), (m) => down.forEach((b) => drop() || b.push(m))); };
  join(); join();
  for (let step = 0; step < 90; step++) { if (step === 40) join(); const i = r(C.length), p = C[i], what = r(4);
    if (!what) { if (p.s.rows && p.s.meta) { edits++; mutate(p.s, r, p.next); p.c.save(copy(p.s)); } } else if (what === 1) { if (up.length) hear(r(up.length)); } else if (what === 2) { if (down[i].length) p.c.receive(down[i].splice(r(down[i].length), 1)[0]); } else if (!r(4)) p.c.ask(); }
  lossy = false; for (let k = 0; k < 40; k++) { C.forEach((p) => p.c.ask()); for (let n = 0; up.length || down.some((b) => b.length); n++) { must(n < 1e4, "never quiet"); while (up.length) hear(); down.forEach((b, i) => { while (b.length) C[i].c.receive(b.shift()); }); } }
  for (const p of C) { must(!p.c.waiting, "waiting", seed); must(canon(p.c.state) === canon(srv.state) && canon(p.s) === canon(srv.state), "not equal", seed, "\n" + canon(p.c.state), "\n" + canon(srv.state)); }
}
console.log(`1000 runs, 3 clients, one late, any order, ${lost} messages lost, ${edits} changes, every third run with a server that refuses some: all equal the server`);
void [flick, vanished];
// What does the loser see?
for (const [name, mine, theirs, allow] of [["same field", (s) => (s.rows[0].label = "mine"), (s) => (s.rows[0].label = "theirs")], ["I edit, they delete the row", (s) => (s.rows[0].label = "mine"), (s) => s.rows.shift()], ["server refuses mine", (s) => (s.rows[0].label = "mine"), (s) => (s.title = "x"), (m) => m.c !== "a"]]) for (const mineFirst of [true, false]) {
  const srv = server({ rows: [row(1)] }, allow), q = [], seen = [], A = client("a", (t) => q.push(t), (s) => seen.push(s.rows[0]?.label ?? "(no row)")), B = client("b", (t) => q.push(t)), all = (t) => { A.receive(t); B.receive(t); };
  A.ask(); B.ask(); while (q.length) srv.receive(q.shift(), all, all);
  const x = copy(A.state); mine(x); A.save(x); const y = copy(B.state); theirs(y); B.save(y); if (!mineFirst) q.reverse(); while (q.length) srv.receive(q.shift(), all, all);
  console.log(name.padEnd(28), mineFirst ? "mine first  " : "theirs first", "I see: mine ->", seen.slice(1).join(" -> ") || "(no change)");
}
const big = { rows: Array.from({ length: 1000 }, (_, i) => row(i)) }; let A; const srv = server(big); A = client("a", () => {}); A.receive(JSON.stringify({ s: 1, state: big, seen: {} })); let i = 1; const w = A.state.rows.map((q) => (q.id === 500 ? { ...q, n: 5 } : q)); A.save({ rows: w }); console.log("1,000 rows, one own change waiting: ms per foreign change", ms(() => A.receive(JSON.stringify({ s: ++i, c: "b", i, r: [{ p: ["rows", i, "n"], v: i }] })), 21)); void srv;
console.log("size: client", await size(`export * from "./v/rec-server/client.js"`), "with diff, with apply for the store", await size(`export * from "./v/rec-server/client.js"; export { apply } from "./v/rec-diff/diff.js"`), "| server", await size(`export * from "./v/rec-server/server.js"`));
