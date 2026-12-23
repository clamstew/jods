// Store-only timings in Node: no DOM. Prints the median of several runs.
// Usage: node bench/node.mjs <jods 3.4 dist dir> <dir with @preact/signals-core in node_modules>
import { resolve } from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";

const [dist, scratch] = process.argv.slice(2).map((p) => resolve(p));
const load = (p) => import(pathToFileURL(p).href);
const moon = await load(resolve(import.meta.dirname, "../src/index.ts"));
const j34 = await load(resolve(dist, "index.js"));
const j34batch = await load(resolve(dist, "batch.js"));
const j34history = await load(resolve(dist, "history.js"));
const sig = await load(resolve(scratch, "node_modules/@preact/signals-core/dist/signals-core.mjs"));

const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i, n: i, label: "row " + i }));
let sink = 0;
let v = 1; // every write stores a new value, so no write is skipped as "no change"

/** Median ns per call of fn, over `runs` runs of `iters` calls each. */
function time(fn, iters, runs = 15) {
  for (let i = 0; i < Math.min(iters, 2000); i++) fn(i);
  const out = [];
  for (let r = 0; r < runs; r++) {
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < iters; i++) fn(i);
    out.push(Number(process.hrtime.bigint() - t0) / iters);
  }
  return out.sort((a, b) => a - b)[runs >> 1];
}
const fmt = (ns) => (ns == null ? "–" : ns >= 1e6 ? (ns / 1e6).toFixed(2) + " ms" : ns >= 1e3 ? (ns / 1e3).toFixed(1) + " µs" : ns.toFixed(0) + " ns");
const table = [];
// Effects are stopped after each section, so one section does not slow the next.
const stops = [];
const row = (name, a, b, c) => { for (const stop of stops.splice(0)) stop(); table.push([name, fmt(a), fmt(b), fmt(c)]); console.error("  done:", name, ((Date.now() - started) / 1000).toFixed(1) + " s"); };
const started = Date.now();

// 1. One write, one subscriber.
{
  const a = j34.store({ n: 0 }); j34.onUpdate(a, () => { sink++; });
  const b = moon.store({ n: 0 }); const stopB = moon.effect(() => { sink += b.n; });
  const c = sig.signal(0); const stopC = sig.effect(() => { sink += c.value; });
  stops.push(stopB, stopC);
  row("Write, 1 subscriber", time((i) => { a.n = v++; }, 20000), time((i) => { b.n = v++; }, 200000), time((i) => { c.value = v++; }, 200000));
}
// 2. One read.
{
  const a = j34.store({ n: 1 }), b = moon.store({ n: 1 }), c = sig.signal(1);
  row("Read", time(() => { sink += a.n; }, 1e6), time(() => { sink += b.n; }, 1e6), time(() => { sink += c.value; }, 1e6));
}
// 3. 1,000 rows with a subscriber each, write one.
{
  const N = 1000;
  const a = j34.store({ rows: rows(N) });
  for (let i = 0; i < N; i++) a.subscribe(() => { sink += a.rows[i].n; });
  const b = moon.store({ rows: rows(N) });
  for (let i = 0; i < N; i++) { const r = b.rows[i]; stops.push(moon.effect(() => { sink += r.n; })); }
  const c = rows(N).map((r) => sig.signal(r.n));
  for (let i = 0; i < N; i++) stops.push(sig.effect(() => { sink += c[i].value; }));
  row("1,000 rows with a subscriber each, write one",
    time((i) => { a.rows[i % N].n = v++; }, 300, 9), time((i) => { b.rows[i % N].n = v++; }, 20000), time((i) => { c[i % N].value = v++; }, 200000));
}
// 4. 1,000 row writes in one batch, 1 subscriber.
{
  const N = 1000;
  const a = j34.store({ rows: rows(N) }); j34.onUpdate(a, () => { sink++; });
  const b = moon.store({ rows: rows(N) }); moon.onUpdate(b, () => { sink++; });
  const c = rows(N).map((r) => sig.signal(r.n)); stops.push(sig.effect(() => { for (const s of c) sink += s.value; }));
  row("1,000 row writes in a batch",
    time((k) => j34batch.batch(a, () => { for (let i = 0; i < N; i++) a.rows[i].n = v++; }), 30, 9),
    time((k) => moon.batch(() => { for (let i = 0; i < N; i++) b.rows[i].n = v++; }), 300, 9),
    time((k) => sig.batch(() => { for (let i = 0; i < N; i++) c[i].value = v++; }), 300, 9));
}
// 5. Make a store of 1,000 rows and read every row once.
{
  const N = 1000;
  row("Create 1,000 rows and read each once",
    time(() => { const s = j34.store({ rows: rows(N) }); for (let i = 0; i < N; i++) sink += s.rows[i].n; }, 30, 9),
    time(() => { const s = moon.store({ rows: rows(N) }); for (let i = 0; i < N; i++) sink += s.rows[i].n; }, 300, 9),
    time(() => { const s = rows(N).map((r) => ({ id: r.id, n: sig.signal(r.n), label: sig.signal(r.label) })); for (let i = 0; i < N; i++) sink += s[i].n.value; }, 300, 9));
}
// 6. A computed over 10,000 rows, after an unrelated write.
{
  const N = 10000;
  const a = j34.store({ rows: rows(N), other: 0 }); a.sum = j34.computed(() => a.rows.reduce((t, r) => t + r.n, 0));
  const b = moon.store({ rows: rows(N), other: 0, sum: moon.computed((s) => s.rows.reduce((t, r) => t + r.n, 0)) });
  const c = rows(N).map((r) => sig.signal(r.n)); const other = sig.signal(0); const sum = sig.computed(() => c.reduce((t, s) => t + s.value, 0));
  sink += a.sum + b.sum + sum.value;
  row("Read a computed over 10,000 rows after an unrelated write",
    time((i) => { a.other = v++; sink += a.sum; }, 10, 7), time((i) => { b.other = v++; sink += b.sum; }, 1000, 9), time((i) => { other.value = v++; sink += sum.value; }, 1000, 9));
  row("Read that computed after one row changed",
    time((i) => { a.rows[i % N].n = v++; sink += a.sum; }, 10, 7), time((i) => { b.rows[i % N].n = v++; sink += b.sum; }, 100, 9), time((i) => { c[i % N].value = v++; sink += sum.value; }, 300, 9));
}
// 7. One write with undo on, in a store of 10,000 rows.
{
  const N = 10000;
  const a = j34.store({ rows: rows(N) }); const ha = j34history.history(a, { maxEntries: 50 });
  const b = moon.store({ rows: rows(N) }); const hb = moon.undo(b, { limit: 50 });
  row("One write with undo on, 10,000 rows",
    time((i) => { a.rows[i % N].n = v++; }, 10, 5), time((i) => { b.rows[i % N].n = v++; }, 20000), null);
  row("Undo that write",
    time((i) => { a.rows[5].n = v++; ha.back(); }, 10, 5), time((i) => { b.rows[5].n = v++; hb.back(); }, 20000), null);
}
// 8. One write with sync on (the message is made, not sent anywhere), 10,000 rows.
{
  const N = 10000;
  const b = moon.store({ rows: rows(N) });
  moon.sync(b, { postMessage() {}, addEventListener() {} });
  row("One write with sync on, 10,000 rows", null, time((i) => { b.rows[i % N].n = v++; }, 300, 9), null);
}

console.log(`node ${process.version}, load ${os.loadavg().map((x) => x.toFixed(1)).join(" ")}, median of 5 to 15 runs`);
const w = [0, 1, 2, 3].map((i) => Math.max(...table.map((r) => r[i].length), ["", "jods 3.4", "moonshot", "Preact Signals"][i].length));
const line = (r) => "| " + r.map((x, i) => (i === 0 ? x.padEnd(w[i]) : x.padStart(w[i]))).join(" | ") + " |";
console.log(line(["", "jods 3.4", "moonshot", "Preact Signals"]));
console.log(line(w.map((n, i) => (i === 0 ? "-".repeat(n) : "-".repeat(n - 1) + ":"))));
for (const r of table) console.log(line(r));
if (sink === -1) console.log(sink);
