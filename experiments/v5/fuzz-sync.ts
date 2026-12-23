// Random peers write at the same time, over slow wires that sometimes close.
// Afterwards every peer must hold the same state, and no write by the only
// writer of a field may be missing.
import assert from "node:assert/strict";
import { change, snap, store } from "./core.ts";
import { sync } from "./sync.ts";
import { undo } from "./undo.ts";

const RUNS = Number(process.argv[2] ?? 1000);
const LOSS = Number(process.argv[3] ?? 0); // percent of messages that vanish
let seed = 1;
let lossy = false;
const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
Math.random = () => rnd(1e6) / 1e6;

// A clock we move by hand
let now = 0;
let timers: { at: number; id: number; fn: () => void }[] = [];
let ids = 0;
globalThis.setTimeout = ((fn: () => void, ms = 0) => (timers.push({ at: now + ms, id: ++ids, fn }), ids)) as any;
globalThis.clearTimeout = ((id: number) => void (timers = timers.filter((t) => t.id !== id))) as any;
Date.now = () => now;
const pass = (ms: number) => {
  const end = now + ms;
  for (;;) {
    const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!next) break;
    timers.splice(timers.indexOf(next), 1);
    now = next.at;
    next.fn();
  }
  now = end;
};

function network(n: number) {
  const ends = Array.from({ length: n }, () => ({ up: true, on: {} as any }));
  const wires = new Map<string, number>();
  return ends.map((end, i) => ({
    end,
    addEventListener: (t: string, fn: any) => (end.on[t] = fn),
    removeEventListener: (t: string) => delete end.on[t],
    send(data: string) {
      if (!end.up) throw new Error("closed");
      ends.forEach((other, j) => {
        if (i === j || (lossy && rnd(100) < LOSS)) return;
        const key = i + ">" + j;
        const at = Math.max(wires.get(key) ?? 0, now + rnd(120)); // slow, but in order
        wires.set(key, at);
        setTimeout(() => other.up && other.on.message?.({ data }), at - now);
      });
    },
  }));
}

const count = { replaced: 0, moved: 0, removed: 0, closed: 0, undone: 0 };
let bytes = 0;
for (let run = 0; run < RUNS; run++) {
  seed = run * 7919 + 1;
  timers = [];
  const n = 2 + rnd(2);
  const nets = network(n);
  const errors: unknown[] = [];
  const peers = nets.map((net, i) => {
    const s: any = store({
      u: { a: 0, b: { c: 0 } } as any,
      own: {} as any,
      rows: [1, 2, 3].map((id) => ({ id, n: 0, by: {} as any })),
      tags: ["x"],
      ...(run % 5 ? {} : { from: i }), // peers that start differently
    });
    const h = undo(s, { wait: 0 });
    sync(s, { ...net, send: (d: string) => ((bytes += d.length), net.send(d)) } as any, { peer: "p" + i, onError: (e: any) => e.message !== "closed" && errors.push(e) });
    return { s, h, net, wrote: {} as any };
  });
  let id = 10;
  const log: string[] = [];
  lossy = LOSS > 0;
  for (let i = 1; i < 30; i++) {
    const p = peers[rnd(n)];
    const me = "p" + peers.indexOf(p);
    const { s } = p;
    const row = () => s.rows[rnd(s.rows.length || 1)];
    const ops: Record<string, () => void> = {
      field: () => (s.u.a = i),
      deep: () => s.u.b && (s.u.b.c = i),
      replace: () => ((s.u = { a: i, b: { c: i, [me]: i } }), count.replaced++),
      spread: () => ((s.u = { ...s.u, a: i }), count.replaced++),
      own: () => ((s.own[me] = i), (p.wrote.own = i)),
      drop: () => delete s.u.b,
      put: () => (s.u.b = { c: i }),
      row: () => row() && (row().n = i),
      push: () => s.rows.push({ id: ++id, n: i, by: {} }),
      insert: () => s.rows.splice(rnd(s.rows.length + 1), 0, { id: ++id, n: i, by: {} }),
      remove: () => (s.rows.splice(rnd(s.rows.length || 1), 1), count.removed++),
      move: () => change(s, () => { const [r] = s.rows.splice(rnd(s.rows.length || 1), 1); if (r) s.rows.splice(rnd(s.rows.length + 1), 0, r); count.moved++; }),
      sort: () => s.rows.sort((a: any, b: any) => a.n - b.n),
      map: () => (s.rows = s.rows.map((r: any) => (r.id % 2 ? { ...r, n: i } : r))),
      tags: () => s.tags.push("t" + i),
      undo: () => (p.h.undo(), count.undone++, (p.wrote.own = snap(s).own[me])),
      close: () => { if (p.net.end.up) { p.net.end.up = false; count.closed++; } },
      open: () => { if (!p.net.end.up) { p.net.end.up = true; p.net.end.on.open(); } },
    };
    const names = Object.keys(ops);
    const name = names[rnd(names.length)];
    log.push(me + "." + name);
    ops[name]();
    pass(rnd(60));
  }
  lossy = false;
  for (const p of peers) if (LOSS || !p.net.end.up) { p.net.end.up = true; p.net.end.on.open(); }
  pass(5000);
  const [first, ...rest] = peers.map((p) => JSON.parse(JSON.stringify(snap(p.s))));
  const where = `run ${run}: ${log.join(" ")}`;
  assert.deepEqual(errors, [], where);
  for (const other of rest) assert.deepEqual(other, first, where);
  peers.forEach((p, i) => assert.equal(first.own["p" + i], p.wrote.own, `${where}: lost write`));
  assert.equal(new Set(first.rows.map((r: any) => r.id)).size, first.rows.length, where);
}
console.log(`sync: ${RUNS} random sessions, all equal.`, count, `${(bytes / RUNS / 1024).toFixed(1)} kB each`);
