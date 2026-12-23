/**
 * Random programs for sync: several peers, one relay.
 *
 * Each peer has its own store, starting from the same data. Peers write
 * at random (fields, whole objects, rows added, removed, moved, sorted,
 * nested lists, plain lists, undo and redo) while messages are delayed:
 * a peer can be "offline" for a long time and then send everything. At
 * the end every message is delivered and all peers must hold equal data.
 *
 * Usage: node test/fuzz-sync.ts [programs=300] [steps=120] [firstSeed=1]
 */
import assert from "node:assert/strict";
import { store, batch, json, computed } from "../src/core.ts";
import { sync } from "../src/sync.ts";
import { undo } from "../src/undo.ts";
import { rng } from "./rng.ts";

/** MESH=1: no relay. Peers read each other's messages in any interleaving. */
const MESH = process.env.MESH === "1";

function program(seed: number, steps: number) {
  const r = rng(seed);
  const n = 2 + r.int(3);
  const soloWriter = seed % 5 === 0; // only peer 0 writes: the others must end up exactly equal to it
  let ids = 0;
  const row = () => ({ id: "r" + ++ids, n: r.int(100), tags: [r.int(9)], sub: r.chance(0.3) ? [{ id: ++ids, t: "x" }] : [] });
  const first = {
    title: "t", count: 0,
    user: { name: "n", prefs: { dark: false, size: 1 } },
    rows: Array.from({ length: r.int(5) }, row),
    plainList: [1, 2, 3],
    byKey: { a: { v: 1 } } as Record<string, any>,
  };

  // The relay: one ordered log. Each peer has an outbox (not sent yet) and a cursor (read so far).
  const logOfAll: { from: number; data: string }[] = [];
  const peers = Array.from({ length: n }, (_, i) => {
    const s: any = store({ ...structuredClone(first), total: computed((s: any) => s.rows.length) });
    const outbox: string[] = [];
    let handler: (e: any) => void = () => {};
    const channel = {
      postMessage: (data: string) => outbox.push(data),
      addEventListener: (type: string, fn: (e: any) => void) => { if (type === "message") handler = fn; },
    };
    let t = 1000 + i; // each peer has its own slightly different wall clock
    const link = sync(s, channel, { peer: "p" + i, now: () => (t += r.int(3)) });
    return { s, outbox, cursor: 0, read: new Array(n).fill(0), deliver: (data: string) => handler({ data }), link, history: undo(s) };
  });

  const write = (who: number): string => {
    const { s, history } = peers[who];
    const rows = s.rows;
    const x = rows.length ? rows[r.int(rows.length)] : undefined;
    switch (r.int(24)) {
      case 0: s.title = "t" + r.int(50); return "title";
      case 1: s.count++; return "count";
      case 2: s.user.name = "n" + r.int(50); return "nested field";
      case 3: s.user.prefs.dark = !s.user.prefs.dark; return "deep field";
      case 4: s.user = { name: "new" + r.int(9), prefs: { dark: true, size: r.int(5) } }; return "replace object";
      case 5: s.user.prefs = { dark: false, size: r.int(5) }; return "replace nested object";
      case 6: rows.push(row()); return "row push";
      case 7: rows.splice(r.int(rows.length + 1), 0, row()); return "row insert";
      case 8: if (rows.length) rows.splice(r.int(rows.length), 1); return "row remove";
      case 9: if (x) x.n = r.int(100); return "row field";
      case 10: if (rows.length > 1) { const i = r.int(rows.length), j = r.int(rows.length); batch(() => { const a = rows[i]; rows[i] = rows[j]; rows[j] = a; }); } return "row swap";
      case 11: if (rows.length > 1) rows.push(rows.shift()); return "row move to end";
      case 12: rows.sort((a: any, b: any) => a.n - b.n || (a.id < b.id ? -1 : 1)); return "sort";
      case 13: rows.reverse(); return "reverse";
      case 14: if (x) x.tags.push(r.int(9)); return "plain list inside row";
      case 15: if (x) x.sub.push({ id: ++ids + who * 1e6, t: "s" + r.int(9) }); return "nested row add";
      case 16: if (x && x.sub.length) x.sub[r.int(x.sub.length)].t = "e" + r.int(9); return "nested row field";
      case 17: if (x && x.sub.length) x.sub.splice(r.int(x.sub.length), 1); return "nested row remove";
      case 18: s.plainList.push(r.int(9)); return "plain list push";
      case 19: s.byKey["k" + r.int(4)] = { v: r.int(9) }; return "add key";
      case 20: delete s.byKey["k" + r.int(4)]; return "delete key";
      case 21: if (rows.length) rows[r.int(rows.length)] = { ...json(x), n: -1, id: x.id }; return "replace row, same id";
      case 22: return history.back() ? "undo" : "nothing to undo";
      default:
        if (r.chance(0.3)) { s.rows = Array.from({ length: r.int(4) }, row); return "replace list"; }
        return history.forward() ? "redo" : "nothing to redo";
    }
  };

  const trace: string[] = [];
  const send = (who: number) => {
    const p = peers[who];
    if (p.outbox.length) logOfAll.push({ from: who, data: p.outbox.shift()! });
  };
  const receive = (who: number) => {
    const p = peers[who];
    if (MESH) {
      // No relay: each peer reads each other peer's messages in order, but
      // may read one peer far ahead of another.
      const from = r.int(n);
      const mine = logOfAll.filter((m) => m.from === from);
      if (from !== who && p.read[from] < mine.length) p.deliver(mine[p.read[from]++].data);
      return;
    }
    if (p.cursor < logOfAll.length) {
      const m = logOfAll[p.cursor++];
      if (m.from !== who) p.deliver(m.data);
    }
  };
  for (let i = 0; i < steps; i++) {
    const who = r.int(n);
    const k = r.int(10);
    if (k < 4) { if (!soloWriter || who === 0) trace.push(`p${who} ${write(who)}`); }
    else if (k < 7) send(who);
    else receive(who);
  }
  // Everyone comes online: all messages are sent and read.
  for (let again = true; again; ) {
    again = false;
    for (let who = 0; who < n; who++) {
      while (peers[who].outbox.length) (send(who), (again = true));
      if (MESH) {
        for (let from = 0; from < n; from++) {
          const mine = logOfAll.filter((m) => m.from === from);
          while (from !== who && peers[who].read[from] < mine.length) (peers[who].deliver(mine[peers[who].read[from]++].data), (again = true));
        }
      } else while (peers[who].cursor < logOfAll.length) (receive(who), (again = true));
    }
  }
  // Lists must be in the same order. The order of an object's keys is not
  // synced (two peers may add keys in different orders), so it is not compared.
  const want = json(peers[0].s);
  for (let who = 1; who < n; who++)
    assert.deepStrictEqual(json(peers[who].s), want, `seed ${seed}: peer ${who} differs from peer 0 after\n  ${trace.join("\n  ")}`);
}

const [programs = 300, steps = 120, firstSeed = 1] = process.argv.slice(2).map(Number);
const t0 = Date.now();
for (let seed = firstSeed; seed < firstSeed + programs; seed++) program(seed, steps);
console.log(`fuzz-sync: ${programs} programs x ${steps} steps passed in ${Date.now() - t0} ms`);
