// node nest-fuzz.mjs <build> <programs> <first seed> > file: one build for each process, as builds share one global. Then compare the files.
// subscribers come and go around stores inside stores. Both builds must tell the same story.
const [, , A, COUNT = "5000", FIRST = "1"] = process.argv;
const load = async (d) => ({ ...(await import(d + "/dist/index.js")), ...(await import(d + "/dist/batch.js")) });
import { createHash } from "node:crypto";
const lib = await load(A);
const run = (lib, seed) => {
  let x = (seed * 7919) % 2147483646 + 1; const rnd = (n) => (x = (x * 48271) % 2147483647) % n;
  const { store, computed, onUpdate, batch } = lib, log = [], say = (...v) => log.push(JSON.stringify(v));
  const inner = [0, 1, 2].map((i) => store({ n: i, o: { p: 0 }, list: [{ v: 1 }] }));
  const outer = [0, 1].map((i) => store({ a: inner[i], b: { deep: inner[2] }, rows: [inner[0], { v: 2 }], n: 0 }));
  inner[2].back = inner[0]; // a store inside a store inside a store
  const names = ["a", "b", "rows", "n"], pickO = () => outer[rnd(2)], pickI = () => inner[rnd(3)];
  const all = outer.map((o) => computed(() => o.a?.n + JSON.stringify(o.b)));
  const subs = []; let id = 0;
  const reads = [(o) => o.a, (o) => o.a?.n, (o) => o.b, (o) => o.b.deep?.o, (o) => o.rows, (o) => o.rows[0], (o) => JSON.stringify(o), () => 0, (o) => o.n, (o, c) => c()];
  const listen = () => {
    const me = ++id, o = pickO(), c = all[outer.indexOf(o)], r1 = reads[rnd(reads.length)], r2 = reads[rnd(reads.length)], own = rnd(2) ? o : pickI(), nested = rnd(6) === 0, quits = rnd(8) === 0; let calls = 0, stop;
    stop = onUpdate(own, () => { calls++; r1(o, c); if (calls % 2) r2(o, c); say(me, calls); if (nested && calls === 2) subs.pop()?.(); if (quits && calls === 3) stop?.(); });
    subs.push(stop);
  };
  const steps = [listen, listen, () => subs.splice(rnd(subs.length || 1), 1)[0]?.(), () => subs.splice(rnd(subs.length || 1), 1)[0]?.(), () => pickI().n++, () => pickI().o.p++, () => pickI().list.push({ v: rnd(5) }), () => { const l = pickI().list; if (l[0]) l[0].v++; }, () => pickO().n++,
    () => (pickO().a = pickI()), () => (pickO().b = { deep: pickI() }), () => (pickO().b.deep = pickI()), () => pickO().rows.push(pickI()), () => pickO().rows.pop(), () => pickO().rows.reverse(), () => { const k = names[rnd(3)], o = pickO(); say(k in o); },
    () => { const o = pickO(), i = pickI(); batch([o, i][rnd(2)], () => { i.n++; o.n++; if (rnd(2)) o.a = i; }); }, () => { say(all[0](), all[1]()); }];
  for (let i = 0; i < 40; i++) { const k = rnd(steps.length); log.push("#" + k); try { steps[k](); } catch (e) { say("error", String(e.message)); } }
  const up = inner.map((s) => s[Symbol.for("jods.n")].s.up?.size ?? 0); subs.forEach((s) => s()); inner.forEach((s) => s.n++);
  return { log: log.join("\n"), up, left: inner.map((s) => s[Symbol.for("jods.n")].s.up?.size ?? 0) };
};
let most = 0, left = 0; const out = [];
for (let seed = +FIRST; seed < +FIRST + +COUNT; seed++) {
  const r = run(lib, seed);
  most = Math.max(most, ...r.up); left = Math.max(left, ...r.left);
  out.push(seed + " " + createHash("sha1").update(r.log).digest("hex").slice(0, 12) + " " + r.log.split("\n[").length);
}
console.log(out.join("\n")); console.error(A.split("/").pop(), "most records at one store:", most, "left when all have stopped:", left);
