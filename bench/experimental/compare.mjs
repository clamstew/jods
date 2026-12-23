// Comparison in the style of agent-perf/bench/core.mjs: every op interleaved over the
// libraries, ROUNDS samples each, medians. usage: node compare.mjs  → JSON on stdout
// (run it in several processes and take the median of medians: see compare-agg.mjs)
import * as PS from '@preact/signals-core';
import { proxy, subscribe as vsub, snapshot as vsnap } from 'valtio/vanilla';
import { computed as vc } from 'valtio-reactive';
import * as A from 'alien-signals';
const BASE = process.env.JODS_BASE || '/tmp/claude-0/s/136392346579/scratchpad/pbase';
const J = { ...(await import(BASE + '/index.js')), batch: (await import(BASE + '/batch.js')).batch };
const X = await import(new URL('./out/proto.js', import.meta.url).href);
let D = null; try { D = await import('deepsignal/core'); } catch (e) { console.error('deepsignal/core not loaded:', e.message); }
const N = 1000, rows = () => Array.from({ length: N }, (_, i) => ({ id: i, label: 'row ' + i, n: 0 }));
let sink = 0, k = 0; const T = {}; const t = (name, lib, mk) => ((T[name] ??= {})[lib] = mk);
{ const L = 'jods 3.4', j = J;
  t('1 write, 1 sub', L, () => { const s = j.store({ count: 0, a: 1, b: 2 }); s.subscribe(() => { sink += s.count }); return () => { s.count = ++k } });
  t('read', L, () => { const s = j.store({ count: 1, a: 1, b: 2 }); return () => { sink += s.count } });
  t('write, no subscriber', L, () => { const s = j.store({ count: 1, a: 1, b: 2 }); return () => { s.count = ++k } });
  t('read nested row s.rows[500].n', L, () => { const s = j.store({ rows: rows() }); return () => { sink += s.rows[500].n } });
  t('computed chain x10', L, () => { const s = j.store({ count: 0 }); let p = j.computed(() => s.count + 1); for (let i = 1; i < 10; i++) { const q = p; p = j.computed(() => q() + 1) } p(); return () => { s.count = ++k; sink += p() } });
  t('fan-out 1000 subs same key', L, () => { const s = j.store({ count: 0 }); for (let i = 0; i < N; i++) s.subscribe(() => { sink += s.count }); return () => { s.count = ++k } });
  t('1000 rows, 1 sub/row, write 1 (path each time)', L, () => { const s = j.store({ rows: rows() }); for (let i = 0; i < N; i++) s.subscribe(() => { sink += s.rows[i].n }); return () => { s.rows[500].n = ++k } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = j.store({ rows: rows() }); for (let i = 0; i < N; i++) { const r = s.rows[i]; s.subscribe(() => { sink += r.n }) } const r5 = s.rows[500]; return () => { r5.n = ++k } });
  t('1000-key store, 1 sub/key, write 1', L, () => { const o = {}; for (let i = 0; i < N; i++) o['k' + i] = 0; const s = j.store(o); for (let i = 0; i < N; i++) { const y = 'k' + i; s.subscribe(() => { sink += s[y] }) } return () => { s.k500 = ++k } });
  t('nested write, 1000 rows, 1 sub', L, () => { const s = j.store({ rows: rows() }); s.subscribe(() => { sink += s.rows[500].n }); return () => { s.rows[500].n = ++k } });
  t('batch 1000 row writes, 1 sub (index loop)', L, () => { const s = j.store({ rows: rows() }); s.subscribe(() => { sink += s.rows[500].n }); return () => { j.batch(s, () => { k++; const r = s.rows; for (let i = 0; i < N; i++) r[i].n = k }) } });
  t('batch 1000 row writes, 1 sub (for-of)', L, () => { const s = j.store({ rows: rows() }); s.subscribe(() => { sink += s.rows[500].n }); return () => { j.batch(s, () => { k++; for (const r of s.rows) r.n = k }) } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = j.store({ rows: rows() }); return () => { for (const r of s.rows) sink += r.n } });
  t('1 row write + snapshot of 1000 rows', L, () => { const s = j.store({ rows: rows() }); return () => { s.rows[500].n = ++k; sink += j.json(s).rows.length } });
  t('1 row write, 1 snapshot subscriber (next, prev)', L, () => { const s = j.store({ rows: rows() }); s.subscribe((n, p) => { sink += n.rows.length }); return () => { s.rows[500].n = ++k } });
  t('create small', L, () => () => { sink += j.store({ count: 0, a: 1, b: 2 }) ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += j.store({ rows: rows() }) ? 1 : 0 });
}
{ const L = 'prototype', j = X;
  t('1 write, 1 sub', L, () => { const s = j.store({ count: 0, a: 1, b: 2 }); j.subscribe(() => { sink += s.count }); return () => { s.count = ++k } });
  t('read', L, () => { const s = j.store({ count: 1, a: 1, b: 2 }); return () => { sink += s.count } });
  t('write, no subscriber', L, () => { const s = j.store({ count: 1, a: 1, b: 2 }); return () => { s.count = ++k } });
  t('read nested row s.rows[500].n', L, () => { const s = j.store({ rows: rows() }); return () => { sink += s.rows[500].n } });
  t('computed chain x10', L, () => { const s = j.store({ count: 0 }); let p = j.computed(() => s.count + 1); for (let i = 1; i < 10; i++) { const q = p; p = j.computed(() => q() + 1) } p(); return () => { s.count = ++k; sink += p() } });
  t('fan-out 1000 subs same key', L, () => { const s = j.store({ count: 0 }); for (let i = 0; i < N; i++) j.subscribe(() => { sink += s.count }); return () => { s.count = ++k } });
  t('1000 rows, 1 sub/row, write 1 (path each time)', L, () => { const s = j.store({ rows: rows() }); for (let i = 0; i < N; i++) j.subscribe(() => { sink += s.rows[i].n }); return () => { s.rows[500].n = ++k } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = j.store({ rows: rows() }); for (let i = 0; i < N; i++) { const r = s.rows[i]; j.subscribe(() => { sink += r.n }) } const r5 = s.rows[500]; return () => { r5.n = ++k } });
  t('1000-key store, 1 sub/key, write 1', L, () => { const o = {}; for (let i = 0; i < N; i++) o['k' + i] = 0; const s = j.store(o); for (let i = 0; i < N; i++) { const y = 'k' + i; j.subscribe(() => { sink += s[y] }) } return () => { s.k500 = ++k } });
  t('nested write, 1000 rows, 1 sub', L, () => { const s = j.store({ rows: rows() }); j.subscribe(() => { sink += s.rows[500].n }); return () => { s.rows[500].n = ++k } });
  t('batch 1000 row writes, 1 sub (index loop)', L, () => { const s = j.store({ rows: rows() }); j.subscribe(() => { sink += s.rows[500].n }); return () => { j.batch(() => { k++; const r = s.rows; for (let i = 0; i < N; i++) r[i].n = k }) } });
  t('batch 1000 row writes, 1 sub (for-of)', L, () => { const s = j.store({ rows: rows() }); j.subscribe(() => { sink += s.rows[500].n }); return () => { j.batch(() => { k++; for (const r of s.rows) r.n = k }) } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = j.store({ rows: rows() }); return () => { for (const r of s.rows) sink += r.n } });
  t('iterate 1000 rows reading n (for-of)', 'prototype via json()', () => { const s = j.store({ rows: rows() }); return () => { for (const r of j.json(s.rows)) sink += r.n } });
  t('1 row write + snapshot of 1000 rows', L, () => { const s = j.store({ rows: rows() }); return () => { s.rows[500].n = ++k; sink += j.json(s).rows.length } });
  t('1 row write, 1 snapshot subscriber (next, prev)', L, () => { const s = j.store({ rows: rows() }); j.subscribe(s, (n, p) => { sink += n.rows.length }); return () => { s.rows[500].n = ++k } });
  t('create small', L, () => () => { sink += j.store({ count: 0, a: 1, b: 2 }) ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += j.store({ rows: rows() }) ? 1 : 0 });
}
{ const L = 'preact', P = PS;
  t('1 write, 1 sub', L, () => { const c = P.signal(0); P.effect(() => { sink += c.value }); return () => { c.value = ++k } });
  t('read', L, () => { const c = P.signal(1); return () => { sink += c.value } });
  t('write, no subscriber', L, () => { const c = P.signal(1); return () => { c.value = ++k } });
  const sr = () => P.signal(rows().map(r => ({ id: r.id, label: P.signal(r.label), n: P.signal(0) })));
  t('read nested row s.rows[500].n', L, () => { const s = sr(); return () => { sink += s.value[500].n.value } });
  t('computed chain x10', L, () => { const c = P.signal(0); let p = P.computed(() => c.value + 1); for (let i = 1; i < 10; i++) { const q = p; p = P.computed(() => q.value + 1) } return () => { c.value = ++k; sink += p.value } });
  t('fan-out 1000 subs same key', L, () => { const c = P.signal(0); for (let i = 0; i < N; i++) P.effect(() => { sink += c.value }); return () => { c.value = ++k } });
  t('1000 rows, 1 sub/row, write 1 (path each time)', L, () => { const s = sr(); for (let i = 0; i < N; i++) P.effect(() => { sink += s.value[i].n.value }); return () => { s.value[500].n.value = ++k } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = sr(); for (let i = 0; i < N; i++) { const r = s.value[i]; P.effect(() => { sink += r.n.value }) } const r5 = s.value[500]; return () => { r5.n.value = ++k } });
  t('1000-key store, 1 sub/key, write 1', L, () => { const s = Array.from({ length: N }, () => P.signal(0)); s.forEach(x => P.effect(() => { sink += x.value })); return () => { s[500].value = ++k } });
  t('nested write, 1000 rows, 1 sub', L, () => { const s = sr(); P.effect(() => { sink += s.value[500].n.value }); return () => { s.value[500].n.value = ++k } });
  t('batch 1000 row writes, 1 sub (index loop)', L, () => { const s = sr(); P.effect(() => { sink += s.value[500].n.value }); return () => { P.batch(() => { k++; const r = s.value; for (let i = 0; i < N; i++) r[i].n.value = k }) } });
  t('batch 1000 row writes, 1 sub (for-of)', L, () => { const s = sr(); P.effect(() => { sink += s.value[500].n.value }); return () => { P.batch(() => { k++; for (const r of s.value) r.n.value = k }) } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = sr(); return () => { for (const r of s.value) sink += r.n.value } });
  t('1 row write + snapshot of 1000 rows', L, () => { const s = sr(); return () => { s.value[500].n.value = ++k; sink += s.value.map(r => ({ id: r.id, label: r.label.value, n: r.n.value })).length } });
  t('create small', L, () => () => { const a = { count: P.signal(0), a: P.signal(1), b: P.signal(2) }; sink += a ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += sr() ? 1 : 0 });
}
if (D) { const L = 'deepsignal', P = PS, ds = D.deepSignal;
  t('1 write, 1 sub', L, () => { const s = ds({ count: 0, a: 1, b: 2 }); P.effect(() => { sink += s.count }); return () => { s.count = ++k } });
  t('read', L, () => { const s = ds({ count: 1, a: 1, b: 2 }); return () => { sink += s.count } });
  t('write, no subscriber', L, () => { const s = ds({ count: 1, a: 1, b: 2 }); return () => { s.count = ++k } });
  t('read nested row s.rows[500].n', L, () => { const s = ds({ rows: rows() }); return () => { sink += s.rows[500].n } });
  t('computed chain x10', L, () => { const s = ds({ count: 0 }); let p = P.computed(() => s.count + 1); for (let i = 1; i < 10; i++) { const q = p; p = P.computed(() => q.value + 1) } return () => { s.count = ++k; sink += p.value } });
  t('fan-out 1000 subs same key', L, () => { const s = ds({ count: 0 }); for (let i = 0; i < N; i++) P.effect(() => { sink += s.count }); return () => { s.count = ++k } });
  t('1000 rows, 1 sub/row, write 1 (path each time)', L, () => { const s = ds({ rows: rows() }); for (let i = 0; i < N; i++) P.effect(() => { sink += s.rows[i].n }); return () => { s.rows[500].n = ++k } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = ds({ rows: rows() }); for (let i = 0; i < N; i++) { const r = s.rows[i]; P.effect(() => { sink += r.n }) } const r5 = s.rows[500]; return () => { r5.n = ++k } });
  t('1000-key store, 1 sub/key, write 1', L, () => { const o = {}; for (let i = 0; i < N; i++) o['k' + i] = 0; const s = ds(o); for (let i = 0; i < N; i++) { const y = 'k' + i; P.effect(() => { sink += s[y] }) } return () => { s.k500 = ++k } });
  t('nested write, 1000 rows, 1 sub', L, () => { const s = ds({ rows: rows() }); P.effect(() => { sink += s.rows[500].n }); return () => { s.rows[500].n = ++k } });
  t('batch 1000 row writes, 1 sub (index loop)', L, () => { const s = ds({ rows: rows() }); P.effect(() => { sink += s.rows[500].n }); return () => { P.batch(() => { k++; const r = s.rows; for (let i = 0; i < N; i++) r[i].n = k }) } });
  t('batch 1000 row writes, 1 sub (for-of)', L, () => { const s = ds({ rows: rows() }); P.effect(() => { sink += s.rows[500].n }); return () => { P.batch(() => { k++; for (const r of s.rows) r.n = k }) } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = ds({ rows: rows() }); return () => { for (const r of s.rows) sink += r.n } });
  t('create small', L, () => () => { sink += ds({ count: 0, a: 1, b: 2 }) ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += ds({ rows: rows() }) ? 1 : 0 });
}
{ const L = 'alien';
  t('1 write, 1 sub', L, () => { const c = A.signal(0); A.effect(() => { sink += c() }); return () => { c(++k) } });
  t('read', L, () => { const c = A.signal(1); return () => { sink += c() } });
  t('write, no subscriber', L, () => { const c = A.signal(1); return () => { c(++k) } });
  const sr = () => rows().map(r => ({ id: r.id, label: A.signal(r.label), n: A.signal(0) }));
  t('read nested row s.rows[500].n', L, () => { const s = sr(); return () => { sink += s[500].n() } });
  t('computed chain x10', L, () => { const c = A.signal(0); let p = A.computed(() => c() + 1); for (let i = 1; i < 10; i++) { const q = p; p = A.computed(() => q() + 1) } return () => { c(++k); sink += p() } });
  t('fan-out 1000 subs same key', L, () => { const c = A.signal(0); for (let i = 0; i < N; i++) A.effect(() => { sink += c() }); return () => { c(++k) } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = sr(); for (let i = 0; i < N; i++) { const r = s[i]; A.effect(() => { sink += r.n() }) } const r5 = s[500]; return () => { r5.n(++k) } });
  t('1000-key store, 1 sub/key, write 1', L, () => { const s = Array.from({ length: N }, () => A.signal(0)); s.forEach(x => A.effect(() => { sink += x() })); return () => { s[500](++k) } });
  t('batch 1000 row writes, 1 sub (for-of)', L, () => { const s = sr(); A.effect(() => { sink += s[500].n() }); return () => { A.startBatch(); k++; for (const r of s) r.n(k); A.endBatch() } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = sr(); return () => { for (const r of s) sink += r.n() } });
  t('create small', L, () => () => { const a = { count: A.signal(0), a: A.signal(1), b: A.signal(2) }; sink += a ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += sr() ? 1 : 0 });
}
{ const L = 'valtio'; const sub = (s, f) => vsub(s, f, true);
  t('1 write, 1 sub', L, () => { const s = proxy({ count: 0, a: 1, b: 2 }); sub(s, () => { sink += s.count }); return () => { s.count = ++k } });
  t('read', L, () => { const s = proxy({ count: 1, a: 1, b: 2 }); return () => { sink += s.count } });
  t('write, no subscriber', L, () => { const s = proxy({ count: 1, a: 1, b: 2 }); return () => { s.count = ++k } });
  t('read nested row s.rows[500].n', L, () => { const s = proxy({ rows: rows() }); return () => { sink += s.rows[500].n } });
  t('computed chain x10', L, () => { const s = proxy({ count: 0 }); let p = vc({ v: () => s.count + 1 }); for (let i = 1; i < 10; i++) { const q = p; p = vc({ v: () => q.v + 1 }) } return () => { s.count = ++k; sink += p.v } });
  t('fan-out 1000 subs same key', L, () => { const s = proxy({ count: 0 }); for (let i = 0; i < N; i++) sub(s, () => { sink += s.count }); return () => { s.count = ++k } });
  t('1000 rows, 1 sub/row, write 1 (row held)', L, () => { const s = proxy({ rows: rows() }); for (let i = 0; i < N; i++) { const r = s.rows[i]; sub(r, () => { sink += r.n }) } const r5 = s.rows[500]; return () => { r5.n = ++k } });
  t('nested write, 1000 rows, 1 sub', L, () => { const s = proxy({ rows: rows() }); sub(s, () => { sink += s.rows[500].n }); return () => { s.rows[500].n = ++k } });
  t('iterate 1000 rows reading n (for-of)', L, () => { const s = proxy({ rows: rows() }); return () => { for (const r of s.rows) sink += r.n } });
  t('1 row write + snapshot of 1000 rows', L, () => { const s = proxy({ rows: rows() }); return () => { s.rows[500].n = ++k; sink += vsnap(s).rows.length } });
  t('create small', L, () => () => { sink += proxy({ count: 0, a: 1, b: 2 }) ? 1 : 0 });
  t('create 1000 rows', L, () => () => { sink += proxy({ rows: rows() }) ? 1 : 0 });
}
// Delivery points (prototype only, plus preact for scale): 1,000 writes.
{ const j = X, P = PS;
  const one = (deliver) => () => { const s = j.store({ count: 0 }); j.subscribe(() => { sink += s.count }); return deliver(() => { for (let i = 0; i < N; i++) s.count = ++k }) };
  t('1000 writes to one key, 1 sub', 'proto: sync each write', one(f => f));
  t('1000 writes to one key, 1 sub', 'proto: batch()', one(f => () => j.batch(f)));
  t('1000 writes to one key, 1 sub', 'proto: auto + flushSync', one(f => () => { j.setAutoBatch(true); f(); j.flushSync(); j.setAutoBatch(false) }));
  t('1000 writes to one key, 1 sub', 'preact: no batch', () => { const c = P.signal(0); P.effect(() => { sink += c.value }); return () => { for (let i = 0; i < N; i++) c.value = ++k } });
  t('1000 writes to one key, 1 sub', 'preact: batch()', () => { const c = P.signal(0); P.effect(() => { sink += c.value }); return () => { P.batch(() => { for (let i = 0; i < N; i++) c.value = ++k }) } });
  const many = (deliver) => () => { const o = {}; for (let i = 0; i < N; i++) o['k' + i] = 0; const s = j.store(o); const keys = Object.keys(o); for (const y of keys) j.subscribe(() => { sink += s[y] }); return deliver(() => { k++; for (const y of keys) s[y] = k }) };
  t('1000 writes to 1000 keys, 1 sub each', 'proto: sync each write', many(f => f));
  t('1000 writes to 1000 keys, 1 sub each', 'proto: batch()', many(f => () => j.batch(f)));
  t('1000 writes to 1000 keys, 1 sub each', 'proto: auto + flushSync', many(f => () => { j.setAutoBatch(true); f(); j.flushSync(); j.setAutoBatch(false) }));
  const pm = (b) => () => { const s = Array.from({ length: N }, () => P.signal(0)); s.forEach(x => P.effect(() => { sink += x.value })); const f = () => { k++; for (const x of s) x.value = k }; return b ? () => P.batch(f) : f };
  t('1000 writes to 1000 keys, 1 sub each', 'preact: no batch', pm(false));
  t('1000 writes to 1000 keys, 1 sub each', 'preact: batch()', pm(true));
  t('1 write, 1 sub', 'proto: auto + flushSync', () => { const s = j.store({ count: 0 }); j.subscribe(() => { sink += s.count }); return () => { j.setAutoBatch(true); s.count = ++k; j.flushSync(); j.setAutoBatch(false) } });
}
const only = process.env.ONLY;
const now = () => Number(process.hrtime.bigint()), R = +(process.env.ROUNDS || 15), MS = 4e6, out = {};
for (const [name, libs] of Object.entries(T)) { if (only && !new RegExp(only).test(name)) continue;
  const L = Object.entries(libs).map(([l, mk]) => { const f = mk(); let n = 1; for (;;) { const a = now(); for (let i = 0; i < n; i++) f(); const d = now() - a; if (d > MS) return { l, f, n: Math.max(1, Math.ceil(n * MS / d)), s: [] }; n *= 2 } });
  for (let r = -3; r < R; r++) { L.push(L.shift()); for (const x of L) { const a = now(); for (let i = 0; i < x.n; i++) x.f(); const d = (now() - a) / x.n; if (r >= 0) x.s.push(d) } }
  for (const x of L) { x.s.sort((a, b) => a - b); (out[name] ??= {})[x.l] = x.s[Math.floor(.5 * x.s.length)] } }
console.log(JSON.stringify(out)); if (!sink) console.log('?');
