/**
 * Finds the shortest order of events after which two copies differ.
 * `make(i, send, start, now)` returns one copy: `{ do(op), receive(message), state() }`.
 */
const rng = (seed) => (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const names = "ABCDE", at = (s, id) => s.rows.findIndex((r) => r.id === id);
/** What a change does to a state: use it in `do` when your copy is a plain object or a store. */
export const run = (s, op) => {
  const i = at(s, op.id);
  if (op.t === "title") s.title = op.v;
  if (op.t === "add") s.rows.splice(Math.min(op.at, s.rows.length), 0, { id: op.id, text: op.v, done: false });
  if (i < 0) return;
  if (op.t === "edit") s.rows[i][op.f] = op.v;
  if (op.t === "remove") s.rows.splice(i, 1);
  if (op.t === "move") s.rows.splice(op.to, 0, ...s.rows.splice(i, 1));
};
const say = { title: (o) => `title = "${o.v}"`, add: (o) => `adds row ${o.id} at ${o.at}`, edit: (o) => `row ${o.id}: ${o.f} = "${o.v}"`, remove: (o) => `removes row ${o.id}`, move: (o) => `moves row ${o.id} to ${o.to}` };
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
export const check = async (make, { runs = 1000, steps = 14, peers = 2, ops = ["title", "add", "edit", "remove", "move"], who = () => true, anyOrder = false, seed: from = 1, settle = () => null } = {}) => {
  const start = { title: "start", rows: [{ id: 1, text: "one", done: false }, { id: 2, text: "two", done: false }] };
  /** One run. Returns what went wrong, or nothing. */
  const play = async (plan) => {
    const line = {}, box = (a, b) => (line[a + "-" + b] ??= []); let clock = 0, talk = 0; const gone = new Set(), added = new Set();
    const copies = []; for (let i = 0; i < peers; i++) copies.push(make(i, (m) => { for (let j = 0; j < peers; j++) if (j !== i) box(i, j).push(m); }, JSON.parse(JSON.stringify(start)), () => 1000 + (clock >> 1))); // two steps can share one millisecond
    const hear = async (a, b, k) => { const q = box(a, b); if (!q.length) return; await copies[b].receive(q.splice(anyOrder ? k % q.length : 0, 1)[0]); await settle(); };
    try {
      for (const e of plan) { clock++;
        if (e.op) { const now = copies[e.i].state(); if (e.op.id && e.op.t !== "add" && at(now, e.op.id) < 0) continue; if (e.op.t === "add") added.add(e.op.id); if (e.op.t === "remove") gone.add(e.op.id); await copies[e.i].do(e.op); await settle(); }
        else await hear(e.a, e.b, e.k); }
      for (let on = true; on; ) { on = false; for (let a = 0; a < peers; a++) for (let b = 0; b < peers; b++) if (box(a, b).length) { on = true; if (++talk > 500) return { why: "they never stop sending" }; await hear(a, b, 0); } }
      const s = copies.map((c) => c.state()), t = s.map(canon);
      if (new Set(t).size > 1) return { why: "they end up different", s: t };
      const ids = s[0].rows.map((r) => r?.id);
      if (new Set(ids).size < ids.length) return { why: "a row is there twice", s: [t[0]] };
      for (const id of added) if (!gone.has(id) && !ids.includes(id)) return { why: `row ${id} was added, nobody removed it, and it is gone`, s: [t[0]] };
    } catch (e) { return { why: "it throws " + e.message }; } finally { copies.forEach((c) => c.stop?.()); }
  };
  let bad = 0, first, tried = 0;
  for (let n = from; n < from + runs; n++) {
    const r = rng(n * 7919), plan = []; let id = 2;
    for (let k = 0; k < steps; k++) {
      const i = r(peers), t = ops[r(ops.length)];
      if (r(2)) { const f = ["text", "done"][r(2)]; const op = { title: { v: "t" + k }, add: { id: id + 1, at: r(3), v: "new" }, edit: { id: 1 + r(id), f, v: f === "done" ? !r(2) : "e" + k }, remove: { id: 1 + r(id) }, move: { id: 1 + r(id), to: r(3) } }[t]; if (t === "add") id++; if (who(i, t)) plan.push({ i, op: { t, ...op } }); }
      else { const b = r(peers); if (b !== i) plan.push({ a: i, b, k: r(9) }); }
    }
    if (!(await play(plan))) continue; bad++;
    if (bad > 25) continue; // enough to pick the shortest from
    for (let i = 0; i < plan.length; ) { const less = plan.filter((_, j) => j !== i); tried++; if (await play(less)) { plan.splice(0, plan.length, ...less); i = 0; } else i++; }
    if (!first || plan.length < first.length) first = plan;
  }
  if (!bad) return { ok: true, text: `ok in ${runs} runs` };
  const w = await play(first);
  return { ok: false, bad, plan: first, text: `${bad} of ${runs} runs go wrong. Shortest: ${w.why}\n` + first.map((e, i) => `  ${i + 1}. ` + (e.op ? `${names[e.i]} ${say[e.op.t](e.op)}` : `${names[e.b]} hears ${names[e.a]}`)).join("\n") + "\n  Then every message arrives." + (w.s || []).map((t, i) => `\n  ${w.s.length > 1 ? names[i] : "All"}: ${t}`).join("") };
};
