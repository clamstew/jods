// Two tabs save to one key. Each writes its own fields and rows; storage is
// sometimes full or holds broken text. Nothing either tab wrote may be lost.
import assert from "node:assert/strict";
import { snap, store } from "./core.ts";
import { save } from "./save.ts";

const RUNS = Number(process.argv[2] ?? 3000);
let seed = 1;
const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
let timers = new Map<number, () => void>();
let ids = 0;
globalThis.setTimeout = ((fn: () => void) => (timers.set(++ids, fn), ids)) as any;
globalThis.clearTimeout = ((id: number) => void timers.delete(id)) as any;
const fire = () => { const run = [...timers.values()]; timers = new Map(); run.forEach((fn) => fn()); };

for (let run = 0; run < RUNS; run++) {
  seed = run * 7919 + 1;
  timers = new Map();
  const data = new Map<string, string>();
  let full = false;
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new Error("full"); data.set(k, v); },
  };
  if (run % 4 === 0) data.set("k", '{"rows":[{"id":1,');
  const errors: any[] = [];
  const open = () => {
    const s: any = store({ a: 0, b: 0, both: { a: 0, b: 0 }, rows: [] });
    return { s, stop: save(s, "k", { storage, onError: (e) => errors.push(e) }) };
  };
  const tabs = [open(), open()];
  const wrote: any = [{ n: 0, rows: new Set() }, { n: 0, rows: new Set() }];
  for (let i = 1; i < 20; i++) {
    const t = rnd(2);
    const { s } = tabs[t];
    const me = "ab"[t];
    const op = rnd(6);
    if (op < 2) s[me] = s.both[me] = wrote[t].n = i;
    if (op === 2) { const id = me + i; s.rows.push({ id }); wrote[t].rows.add(id); }
    if (op === 3) { const own = s.rows.findIndex((r: any) => r.id[0] === me); if (own >= 0) wrote[t].rows.delete(s.rows.splice(own, 1)[0].id); }
    if (op === 4) full = !rnd(3);
    if (op === 5 && !full) { tabs[t].stop(); tabs[t] = open(); assert.equal(tabs[t].s[me], wrote[t].n, `run ${run}: reload`); }
    if (rnd(2)) fire();
  }
  full = false;
  tabs.forEach((t) => (t.s.last = 1) && t.stop());
  const end = JSON.parse(data.get("k")!);
  assert.deepEqual([end.a, end.b, end.both.a, end.both.b], [wrote[0].n, wrote[1].n, wrote[0].n, wrote[1].n], `run ${run}`);
  assert.deepEqual(end.rows.map((r: any) => r.id).sort(), [...wrote[0].rows, ...wrote[1].rows].sort(), `run ${run}`);
  if (run % 4 === 0) assert.equal(data.get("k.backup"), '{"rows":[{"id":1,', "broken data is kept");
}
console.log(`save: ${RUNS} random two-tab sessions, nothing lost`);
