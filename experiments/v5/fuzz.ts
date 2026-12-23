// Random programs on a store and on plain objects must end the same.
// Rows are held in variables while lists move, are sorted, undone and rolled back.
import assert from "node:assert/strict";
import { change, onChange, snap, store } from "./core.ts";
import { undo } from "./undo.ts";

const RUNS = Number(process.argv[2] ?? 4000);
let seed = 7;
const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
const copy = (v: any) => JSON.parse(JSON.stringify(v));

for (let run = 0; run < RUNS; run++) {
  seed = run * 7919 + 1;
  const init = () => ({ n: 0, rows: [1, 2, 3].map((id) => ({ id, n: 0, tags: ["a"] })), box: { a: { x: 1 }, b: null as any }, map: {} as any });
  const s: any = store(init());
  const m: any = init();
  const seen: [any, string][] = [];
  let state = snap(s);
  onChange(s, (next, prev) => {
    assert.equal(prev, state, `run ${run}: prev is the last next`);
    assert.notEqual(next, prev);
    state = next;
    seen.push([next, JSON.stringify(next)]);
  });
  let held: [any, any] | undefined; // the same row in the store and in the model
  let id = 10;
  const log: string[] = [];
  const ops: [string, () => void][] = [
    ["n++", () => (s.n++, m.n++)],
    ["push", () => { const v = { id: ++id, n: id, tags: [] }; s.rows.push(copy(v)); m.rows.push(v); }],
    ["shift", () => { const r = m.rows.shift(); s.rows.shift(); if (r && r === held?.[1]) held = undefined; }],
    ["splice", () => { const [i, n] = [rnd(4), rnd(2)]; const v = { id: ++id, n: 0, tags: [] }; s.rows.splice(i, n, copy(v)); m.rows.splice(i, n, v).forEach((r: any) => r === held?.[1] && (held = undefined)); }],
    ["reverse", () => (s.rows.reverse(), m.rows.reverse())],
    ["sort", () => { const by = (a: any, b: any) => (a.n * 7) % 5 - (b.n * 7) % 5 || a.id - b.id; s.rows.sort(by); m.rows.sort(by); }],
    ["hold", () => { const i = rnd(m.rows.length || 1); if (m.rows[i]) held = [rnd(2) ? s.rows[i] : s.rows.find((r: any) => r.id === m.rows[i].id), m.rows[i]]; }],
    ["held.n", () => { if (held) { held[0].n = held[1].n = rnd(50); } }],
    ["held.tags", () => { if (held) { held[0].tags.push("t"); held[1].tags.push("t"); } }],
    ["swap", () => { const [i, j] = [rnd(3), rnd(3)]; if (m.rows[i] && m.rows[j] && i !== j) { [s.rows[i], s.rows[j]] = [s.rows[j], s.rows[i]]; [m.rows[i], m.rows[j]] = [m.rows[j], m.rows[i]]; held = undefined; } }],
    ["filter", () => { s.rows = s.rows.filter((r: any) => r.n % 3); m.rows = m.rows.filter((r: any) => r.n % 3); held = undefined; }],
    ["select", () => { if (m.rows[0]) { s.box.b = s.rows[0]; m.box.b = copy(m.rows[0]); } }],
    ["select.n", () => { if (m.box.b) { s.box.b.n = m.box.b.n = 99; } }],
    ["replace", () => { s.box = { ...s.box, a: { x: rnd(9), inner: s.box.a } }; m.box = { ...m.box, a: { x: m.box.a.x, inner: m.box.a } }; m.box.a.x = s.box.a.x; if (JSON.stringify(m.box).length > 400) { s.box.a = { x: 1 }; m.box.a = { x: 1 }; } }],
    ["map", () => { const k = "k" + rnd(3); s.map[k] = { v: id }; m.map[k] = { v: id }; }],
    ["delete", () => { const k = "k" + rnd(3); delete s.map[k]; delete m.map[k]; }],
    ["throw", () => { const before = JSON.stringify(snap(s)); try { change(s, () => { s.n = -1; s.rows.pop(); if (s.rows[0]) s.rows[0].n = -5; s.box.a.x = -1; throw 1; }); } catch {} assert.equal(JSON.stringify(snap(s)), before); if (held && m.rows.at(-1) === held[1]) held = undefined; }],
    ["group", () => change(s, () => { s.n = m.n = rnd(9); s.box.a.x = m.box.a.x = rnd(9); })],
  ];
  try {
    for (let i = 0; i < 25; i++) {
      const [name, op] = ops[rnd(ops.length)];
      log.push(name);
      op();
      assert.deepEqual(copy(snap(s)), copy(m));
      assert.deepEqual(copy(s), copy(m), "reading through the store");
      if (held) assert.deepEqual(copy(held[0]), copy(held[1]), "held row");
    }
    for (const [value, text] of seen) assert.equal(JSON.stringify(value), text, "a snapshot changed");
  } catch (err: any) {
    console.log(`run ${run}: ${log.join(" ")}`);
    throw err;
  }
}
console.log(`core: ${RUNS} random programs match plain objects`);

// Undo takes back this user's edits and leaves the others'
for (let run = 0; run < RUNS; run++) {
  seed = run * 104729 + 3;
  const s: any = store({ mine: { a: 0, b: 0 }, theirs: { a: 0 }, rows: [1, 2, 3].map((id) => ({ id, me: 0, you: 0 })) });
  const h = undo(s, { wait: -1 });
  const theirs = { a: 0, you: new Map<number, number>() };
  let steps = 0;
  let id = 10;
  for (let i = 1; i < 15; i++) {
    const row = s.rows[rnd(s.rows.length || 1)];
    if (rnd(3)) {
      const was = snap(s);
      [() => (s.mine.a = i), () => (s.mine = { a: i, b: i }), () => row && (row.me = i), () => s.rows.push({ id: ++id, me: 0, you: 0 }), () => row && s.rows.splice(rnd(s.rows.length), 1)][rnd(5)]();
      if (snap(s) !== was) steps++;
    } else
      change(s, () => { if (row && rnd(2)) { row.you = i; theirs.you.set(row.id, i); } else s.theirs.a = theirs.a = i; }, "remote");
  }
  const end = JSON.stringify(snap(s));
  for (let i = 0; i < steps; i++) h.undo();
  const back = snap(s) as any;
  assert.deepEqual(back.mine, { a: 0, b: 0 }, `undo run ${run}`);
  assert.equal(back.theirs.a, theirs.a);
  assert.deepEqual(back.rows.map((r: any) => r.id).sort(), [1, 2, 3], `undo run ${run}`);
  for (const r of back.rows) assert.equal(r.me, 0);
  for (let i = 0; i < steps; i++) h.redo();
  const again = snap(s) as any;
  const sorted = (v: any) => JSON.stringify({ ...v, rows: [...v.rows].sort((a, b) => a.id - b.id) });
  assert.equal(sorted(again), sorted(JSON.parse(end)), `redo run ${run}`);
}
console.log(`undo: ${RUNS} random sessions with another user's edits mixed in`);
