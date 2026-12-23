// Run the same behaviour probes on jods 3.4 (baseline build) and on the prototype, and
// print the rows where they differ. This is where the "semantic changes" list comes from.
// usage: node semantics.mjs [--all]
const BASE = process.env.JODS_BASE || '/tmp/claude-0/s/136392346579/scratchpad/pbase';
const J = await import(BASE + '/index.js');
const JB = await import(BASE + '/batch.js');
const P = await import(new URL('./out/proto.js', import.meta.url).href);

const libs = {
  'jods 3.4': { store: J.store, computed: J.computed, json: J.json, sub: (s, fn) => s.subscribe(fn), batch: (s, fn) => JB.batch(s, fn) },
  prototype: { store: P.store, computed: P.computed, json: P.json, sub: (s, fn) => P.subscribe(s, fn), batch: (s, fn) => P.batch(s, fn) },
};

const probes = {
  'initial call: next === prev': ({ store, sub }) => { const s = store({ a: 1 }); const calls = []; sub(s, (n, p) => calls.push([n, p, n === p])); s.a = 2; return calls; },
  'callback with no parameters: arguments.length': ({ store, sub }) => { const s = store({ a: 1 }); const calls = []; sub(s, function () { calls.push(arguments.length); s.a; }); return calls; },
  'reads rows[0].n; write rows[1].n → runs': ({ store, sub }) => { const s = store({ rows: [{ n: 0 }, { n: 0 }] }); let c = 0; sub(s, () => { c++; s.rows[0].n; }); s.rows[1].n = 5; return c; },
  'reads s.user only; write s.user.name → runs': ({ store, sub }) => { const s = store({ user: { name: 'a' } }); let c = 0; sub(s, () => { c++; s.user; }); s.user.name = 'b'; return c; },
  'reads s.a only; write s.b → runs': ({ store, sub }) => { const s = store({ a: 1, b: 1 }); let c = 0; sub(s, () => { c++; s.a; }); s.b = 2; return c; },
  'reads nothing → called for every change': ({ store, sub }) => { const s = store({ a: 1, b: { c: 1 } }); let c = 0; sub(s, () => { c++; }); s.a = 2; s.b.c = 2; return c; },
  'self-writing subscriber, first run': ({ store, sub }) => { const s = store({ n: 0 }); let c = 0; sub(s, () => { c++; if (s.n < 5) s.n++; }); return { runs: c, n: s.n }; },
  'self-writing subscriber, after a write': ({ store, sub }) => { const s = store({ n: 0, go: 0 }); let c = 0; sub(s, () => { c++; if (s.go && s.n < 5) s.n++; }); c = 0; s.go = 1; return { runs: c, n: s.n }; },
  'two subscribers feeding each other (bounded by the probe at 1000 runs)': ({ store, sub }) => { const s = store({ a: 0, b: 0, go: 0 }); let c = 0; sub(s, () => { if (s.go) { c++; if (c < 1000) s.b = s.a + 1; } }); sub(s, () => { if (s.go) { c++; if (c < 1000) s.a = s.b + 1; } }); s.go = 1; return { runs: c, a: s.a, b: s.b }; },
  'two subscribers feeding each other, unbounded': ({ store, sub }) => { const s = store({ a: 0, b: 0, go: 0 }); let c = 0; sub(s, () => { if (s.go) { c++; s.b = s.a + 1; } }); sub(s, () => { if (s.go) { c++; s.a = s.b + 1; } }); s.go = 1; return { runs: c, a: s.a, b: s.b }; },
  'throwing subscriber: later ones run, error rethrown each time': ({ store, sub }) => { const s = store({ a: 0 }); const seen = []; let first = true; sub(s, () => { s.a; if (!first) throw new Error('boom'); first = false; }); sub(s, () => { seen.push(s.a); }); let e1, e2; try { s.a = 1; } catch (e) { e1 = e.message; } try { s.a = 2; } catch (e) { e2 = e.message; } return [seen, e1, e2]; },
  'subscribe whose first run throws': ({ store, sub }) => { const s = store({ a: 0 }); let c = 0; let err = ''; try { sub(s, () => { c++; s.a; throw new Error('first'); }); } catch (e) { err = e.message; } try { s.a = 1; } catch (e) { err += '|' + e.message; } return [c, err]; },
  'A unsubscribes B during a notification': ({ store, sub }) => { const s = store({ a: 0 }); const seen = []; let u2; sub(s, () => { s.a; seen.push('A'); if (s.a === 1) u2(); }); u2 = sub(s, () => { s.a; seen.push('B'); }); seen.length = 0; s.a = 1; s.a = 2; return seen; },
  'order inside a batch (A subscribed first reads y; B reads x; write x then y)': ({ store, sub, batch }) => { const s = store({ x: 0, y: 0 }); const seen = []; sub(s, () => { s.y; seen.push('A'); }); sub(s, () => { s.x; seen.push('B'); }); seen.length = 0; batch(s, () => { s.x = 1; s.y = 1; }); return seen; },
  'order without batch, two subscribers of one key': ({ store, sub }) => { const s = store({ x: 0 }); const seen = []; sub(s, () => { s.x; seen.push('A'); }); sub(s, () => { s.x; seen.push('B'); }); seen.length = 0; s.x = 1; return seen; },
  'computed cycle': ({ store, computed }) => { const s = store({ n: 1 }); const a = computed(() => b() + s.n); const b = computed(() => a() + 1); return [String(a()), String(b())]; },
  'computed `this`': ({ store, computed }) => { const s = store({ n: 2, d: computed(function () { return this && this.n * 2; }) }); return s.d; },
  'nested computed resolves on read': ({ store, computed }) => { const s = store({ o: { n: 2, d: computed(() => 7) } }); return [typeof s.o.d, s.o.d]; },
  'computed error caught by subscriber, then recovers': ({ store, sub, computed }) => { const s = store({ n: 0 }); const c = computed(() => { if (s.n === 1) throw new Error('c'); return s.n; }); const seen = []; sub(s, () => { try { seen.push(c()); } catch (e) { seen.push('E'); } }); s.n = 1; s.n = 2; return seen; },
  'computed runs per read while a dependency keeps changing': ({ store, computed }) => { const s = store({ n: 0 }); let runs = 0; const c = computed(() => { runs++; return s.n; }); c(); c(); s.n = 1; c(); c(); return runs; },
  'computed with unchanged result does not re-run a subscriber': ({ store, sub, computed }) => { const s = store({ n: 0 }); const even = computed(() => s.n % 2 === 0); let c = 0; sub(s, () => { c++; even(); }); c = 0; s.n = 2; s.n = 4; return c; },
  'native getter on the initial object': ({ store, sub }) => { const s = store({ a: 1, get dbl() { return this.a * 2; } }); const seen = []; sub(s, () => { seen.push(s.dbl); }); s.a = 2; return seen; },
  'Date / Map / class instance stay raw': ({ store }) => { class K { constructor() { this.v = 1; } } const d = new Date(0), m = new Map(), k = new K(); const s = store({ d, m, k }); return [s.d === d, s.m === m, s.k === k]; },
  'write inside a class instance notifies': ({ store, sub }) => { class K { constructor() { this.v = 1; } } const s = store({ k: new K() }); let c = 0; sub(s, () => { c++; s.k.v; }); s.k.v = 2; return c; },
  'nested proxy identity is stable': ({ store }) => { const s = store({ o: { a: 1 } }); const o = s.o; s.o.a = 2; return o === s.o; },
  'initial object after writes (root copied, nested in place)': ({ store }) => { const init = { a: 1, o: { b: 1 } }; const s = store(init); s.a = 2; s.o.b = 2; return init; },
  'one object at two paths: write via a, subscriber reads via b': ({ store, sub }) => { const o = { n: 0 }; const s = store({ a: o, b: o }); const seen = []; sub(s, () => { seen.push(s.b.n); }); s.a.n = 1; return [seen, s.a === s.b]; },
  'cycle in data': ({ store, sub }) => { const o = { n: 0 }; o.self = o; const s = store({ o }); let c = 0; sub(s, () => { c++; s.o.self.self.n; }); s.o.n = 1; return [c, s.o.self === s.o]; },
  'json keeps a cycle; json(s) === json(s)': ({ store, json }) => { const o = { n: 0 }; o.self = o; const s = store({ o }); const j = json(s); return [j.o.self === j.o, j === json(s)]; },
  'json sharing: untouched root key kept': ({ store, json }) => { const s = store({ a: { x: 1 }, b: { y: [1, 2] } }); const j1 = json(s); s.a.x = 2; const j2 = json(s); return { root: j1 === j2, b: j1.b === j2.b, a: j1.a === j2.a }; },
  'json sharing: untouched sibling row kept': ({ store, json }) => { const s = store({ rows: [{ n: 0 }, { n: 0 }] }); const j1 = json(s); s.rows[0].n = 1; const j2 = json(s); return { rows: j1.rows === j2.rows, row1: j1.rows[1] === j2.rows[1], old: j1.rows[0].n }; },
  'json resolves computed at every depth': ({ store, json, computed }) => { const s = store({ o: { d: computed(() => 7) }, c: computed(() => 1) }); return json(s); },
  'snapshot subscriber: computed at every depth': ({ store, sub, computed }) => { const s = store({ a: 1, o: { d: computed(() => 7) }, c: computed(() => 1) }); const calls = []; sub(s, (n, p) => { calls.push([JSON.stringify(n), JSON.stringify(p)]); }); s.a = 2; return calls; },
  'snapshot subscriber: prev is the last delivered next': ({ store, sub }) => { const s = store({ a: 1 }); const calls = []; let last; sub(s, (n, p) => { calls.push(last === undefined ? 'first' : p === last); last = n; }); s.a = 2; s.a = 3; return calls; },
  'snapshot subscriber: old snapshot untouched by later writes': ({ store, sub }) => { const s = store({ o: { a: 1 } }); const kept = []; sub(s, (n) => { kept.push(n); }); s.o.a = 2; s.o.a = 3; return kept.map(k => k.o.a); },
  'JSON.stringify(store) with computed': ({ store, computed }) => { const s = store({ a: 1, c: computed(() => 2), o: { d: computed(() => 3) } }); return JSON.stringify(s); },
  'Object.keys tracking': ({ store, sub }) => { const s = store({ a: 1 }); const seen = []; sub(s, () => { seen.push(Object.keys(s).join()); }); s.b = 2; delete s.a; return seen; },
  '`in` tracking': ({ store, sub }) => { const s = store({ a: 1 }); const seen = []; sub(s, () => { seen.push('z' in s); }); s.z = 1; delete s.z; return seen; },
  'array length tracking': ({ store, sub }) => { const s = store({ list: [1] }); const seen = []; sub(s, () => { seen.push(s.list.length); }); s.list.push(2); s.list.length = 0; return seen; },
  'array map tracking': ({ store, sub }) => { const s = store({ list: [{ n: 1 }] }); const seen = []; sub(s, () => { seen.push(s.list.map(x => x.n).join()); }); s.list.push({ n: 2 }); s.list[0].n = 5; s.list.sort((a, b) => a.n - b.n); return seen; },
  'array.fill on 3 elements: runs of a subscriber': ({ store, sub }) => { const s = store({ list: [1, 2, 3] }); let c = 0; sub(s, () => { c++; s.list[0]; s.list[1]; s.list[2]; }); c = 0; s.list.fill(0); return c; },
  'array sort that changes nothing notifies': ({ store, sub }) => { const s = store({ list: [1, 2, 3] }); let c = 0; sub(s, () => { c++; s.list.map(x => x); }); c = 0; s.list.sort((a, b) => a - b); return c; },
  'reads list[0]; push → runs': ({ store, sub }) => { const s = store({ list: [1] }); let c = 0; sub(s, () => { c++; s.list[0]; }); c = 0; s.list.push(2); return c; },
  'sort comparator receives proxies (identity with s.list[i])': ({ store }) => { const s = store({ list: [{ n: 2 }, { n: 1 }] }); const a0 = s.list[0]; let same = false; s.list.sort((a, b) => { same ||= a === a0 || b === a0; return a.n - b.n; }); return same; },
  'same-value write notifies': ({ store, sub }) => { const s = store({ a: 1, n: NaN }); let c = 0; sub(s, () => { c++; s.a; s.n; }); c = 0; s.a = 1; s.n = NaN; return c; },
  'assigning a proxy keeps identity': ({ store }) => { const s = store({ a: { n: 1 }, b: null }); s.b = s.a; return s.a === s.b; },
  'batch: computed fresh inside, one notification': ({ store, sub, computed, batch }) => { const s = store({ n: 0 }); const d = computed(() => s.n * 2); let c = 0; const seen = []; sub(s, () => { c++; s.n; }); c = 0; batch(s, () => { s.n = 1; seen.push(d()); s.n = 2; seen.push(d()); }); return [c, seen]; },
  'batch that reverts a value notifies': ({ store, sub, batch }) => { const s = store({ n: 0 }); let c = 0; sub(s, () => { c++; s.n; }); c = 0; batch(s, () => { s.n = 1; s.n = 0; }); return c; },
  'batch that throws: writes kept, subscribers notified': ({ store, sub, batch }) => { const s = store({ n: 0 }); let c = 0; sub(s, () => { c++; s.n; }); c = 0; try { batch(s, () => { s.n = 1; throw new Error('x'); }); } catch {} return [s.n, c]; },
  'frozen nested object is readable': ({ store }) => { const s = store({ o: Object.freeze({ a: 1 }) }); return s.o.a; },
  'subscribe inside a subscriber': ({ store, sub }) => { const s = store({ a: 0 }); const seen = []; sub(s, () => { seen.push('outer' + s.a); if (s.a === 1) sub(s, () => { seen.push('inner' + s.a); }); }); s.a = 1; s.a = 2; return seen; },
  'delete notifies': ({ store, sub }) => { const s = store({ a: 1 }); const seen = []; sub(s, () => { seen.push(s.a); }); delete s.a; return seen.map(String); },
  'methods on the store object': ({ store }) => { const s = store({ a: 1 }); return ['subscribe', 'getState', 'setState', 'toJSON'].filter(k => typeof s[k] === 'function'); },
  'structuredClone(store)': ({ store }) => { const s = store({ a: 1 }); try { return structuredClone(s); } catch (e) { return 'throws ' + e.name; } },
  'spread and Object.entries': ({ store }) => { const s = store({ a: 1, o: { b: 2 } }); return [Object.keys({ ...s }), Object.entries(s).length]; },
  'write of -0 over +0 notifies': ({ store, sub }) => { const s = store({ a: 0 }); let c = 0; sub(s, () => { c++; s.a; }); c = 0; s.a = -0; return c; },
  'subscriber reads a key that does not exist yet; later added': ({ store, sub }) => { const s = store({}); const seen = []; sub(s, () => { seen.push(String(s.later)); }); s.later = 1; return seen; },
  'nested object replaced: subscriber of old child path': ({ store, sub }) => { const s = store({ o: { a: 1 } }); const seen = []; sub(s, () => { seen.push(s.o.a); }); s.o = { a: 2 }; s.o.a = 3; return seen; },
  'holding a row proxy after it was removed: writes still notify row readers': ({ store, sub }) => { const s = store({ rows: [{ n: 0 }] }); const row = s.rows[0]; const seen = []; sub(s, () => { seen.push(row.n); }); s.rows.pop(); row.n = 1; return seen; },
};

const show = (v) => { try { return JSON.stringify(v); } catch { return String(v); } };
const all = process.argv.includes('--all');
let same = 0, diff = 0;
for (const [name, fn] of Object.entries(probes)) {
  const out = {};
  for (const [lib, api] of Object.entries(libs)) { try { out[lib] = show(fn(api)); } catch (e) { out[lib] = 'THROWS ' + (e && e.message || e); } }
  const eq = out['jods 3.4'] === out.prototype;
  eq ? same++ : diff++;
  if (!eq || all) console.log(`${eq ? '  same' : '≠ DIFF'}  ${name}\n          3.4:   ${out['jods 3.4']}\n          proto: ${out.prototype}`);
}
console.log(`\n${same} probes agree, ${diff} differ`);
