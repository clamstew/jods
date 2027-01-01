// node fuzz.mjs <dist> [seconds] [first] [opts json]: several stores that share rows, in every way an app can put them there. What each reader shows must be what a fresh look gives; who reads single keys runs only if what it shows changed.
const [, , D, seconds = 20, from = 1, O = "{}"] = process.argv; const o = { literal: 1, inner: 1, start: 1, undo: 1, move: 1, self: 0, comp: 1, ...JSON.parse(O) };
const { store, onUpdate, flush, json, computed } = await import(D + "/index.js"), { history } = await import(D + "/history.js");
let a = 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)];
const end = Date.now() + seconds * 1e3, wrong = {}; let programs = 0, steps = 0, seed = +from; const told = {};
const bad = (what, info) => { wrong[what] = (wrong[what] || 0) + 1; if (!(told[what])) told[what] = 1, console.log("seed", seed, what, info); throw bad; };
const errs = []; console.error = (...x) => errs.push(x.join(" "));
for (; Date.now() < end; seed++) {
  a = seed; programs++; let n = 0; errs.length = 0;
  const row = (d = 0) => ({ id: ++n, t: "t" + n, tags: int(2) ? ["x" + n] : [], sub: d < 2 && int(2) ? row(d + 1) : null, rows: d < 1 && int(3) ? [row(d + 1)] : [] });
  const start = { rows: [row(), row()], sel: null, map: {}, n: 0 }, fresh = () => o.start && int(4) === 0 ? start : { rows: [row(), row()], sel: null, map: {}, n: 0 };
  const S = []; for (let i = 2 + int(3); i--; ) { let s = fresh(); if (o.inner && S.length && int(3) === 0) s = { ...s, map: { inner: pick(S) } }; S.push(store(s)); }
  const log = [], isStore = (x) => S.includes(x);
  const rowsOf = (s, out = [], seen = new Set()) => { if (o.quiet && s === S[0]) return out; const go = (r) => { if (!r || seen.has(r)) return; seen.add(r); if (isStore(r)) { r.rows.forEach(go); go(r.sel); Object.values(r.map).forEach(go); return; } if (Array.isArray(r)) return r.forEach(go); if (r.card !== undefined) return go(r.card); out.push(r); go(r.sub); r.rows.forEach(go); }; go(s); return out; };
  const show = (r) => r == null ? "-" : isStore(r) ? "S" + r.n : Array.isArray(r) ? "[" + r.map(show) + "]" : r.card !== undefined ? "{" + show(r.card) + "}" : r.t + r.tags.length;
  const readers = [], add = () => { const s = pick(S), i = S.indexOf(s), k = o.quiet && !i ? pick([5, 8]) : int(9), at = int(3); let c;
    if (k === 6) c = computed(() => s.rows.map((r) => r.t + (r.sub?.t ?? "")).join()); if (k === 7) { const c0 = computed(() => show(s.sel)); c = computed(() => c0() + "!"); }
    const see = [() => show(s.sel), () => s.sel?.sub?.t + "|" + s.sel?.tags?.join(), () => s.rows.map((r) => r.t + r.tags.length + (r.sub?.t ?? "")).join(), () => s.rows[at]?.rows.map((r) => r.t).join(), () => Object.keys(s.map) + "|" + Object.values(s.map).map(show), () => JSON.stringify(json(s)), () => c(), () => c(), () => JSON.stringify(json(s))][k];
    const silent = k === 8, r = { i, k, silent, see, seen: undefined, runs: 0 }; r.off = onUpdate(s, () => { r.runs++; r.seen = silent ? undefined : see(); }); if (silent) r.seen = see(); readers.push(r); };
  for (let i = 0; i < 7; i++) add();
  const H = o.undo ? S.filter(() => int(2)).map((s) => ({ s, h: history(s, { maxEntries: int(3) ? 1000 : 2 }) })) : [];
  try {
    for (let step = 0; step < 25; step++) {
      steps++; const runs = readers.map((r) => r.runs);
      for (let w = 1 + int(3); w--; ) {
        const s = pick(S), all = rowsOf(s), r = pick(all), other = pick(rowsOf(pick(S))), k = int(20), i = S.indexOf(s);
        const has = (x, y, seen = new Set()) => x && !seen.has(x) && (x === y || (seen.add(x), has(x.sub, y, seen) || x.rows.some((z) => has(z, y, seen))));
        log.push([i, k, r?.id, other?.id].join(" "));
        if (k === 0) s.sel = other || null; else if (k === 1) s.sel = null; else if (k === 2) s.rows.push(other || row()); else if (k === 3 && s.rows.length) s.rows.splice(int(s.rows.length), 1); else if (k === 4) s.map["k" + int(3)] = other || null; else if (k === 5) delete s.map["k" + int(3)];
        else if (k === 14) s.n++; else if (k === 15 && o.literal) s.sel = { card: other || null, from: 1 }; else if (k === 16 && o.literal) s.map.list = other ? [other, r].filter(Boolean) : []; else if (k === 17 && o.move) s.rows = pick(S).rows; else if (k === 18 && o.literal) s.rows = s.rows.filter((x) => int(4)); else if (k === 19 && o.literal) s.rows = [...pick(S).rows];
        else if (r) { if (k < 9) r.t = "w" + ++n; else if (k === 9) r.tags.push("g" + ++n); else if (k === 10) r.tags = ["n" + ++n]; else if (k === 11 && other && !has(other, r)) r.sub = other; else if (k === 12 && other && !has(other, r)) r.rows.push(other); else if (k === 13 && o.move) { const [x] = r.rows.splice(0, 1); if (x) { x.t = "moved" + ++n; pick(S).rows.push(x); } } }
      }
      if (H.length && int(5) === 0) { const { s, h } = pick(H); log.push("undo" + S.indexOf(s)); int(3) ? h.undo() : h.redo(); }
      flush();
      readers.forEach((r, i) => { const now = r.see(); if (r.silent) { if (now !== r.seen && r.runs === runs[i]) bad("a silent reader was not asked", "\n  store " + r.i + "\n  was " + r.seen.slice(0, 200) + "\n  now " + now.slice(0, 200) + "\n  " + log.slice(-6).join(" ; ")); r.seen = now; } else if (now !== r.seen) bad("reader " + r.k + " shows something old", "\n  store " + r.i + " saw " + String(r.seen).slice(0, 200) + "\n  now      " + String(now).slice(0, 200) + "\n  " + log.slice(-6).join(" ; ")); });
      const by = new Map(); for (const s of S) for (const r of rowsOf(s)) { const was = by.get(r.id); if (was && was !== r) bad("one row, two objects", r.id + " " + log.slice(-4).join(" ; ")); by.set(r.id, r); }
      if (errs.length) bad("console", errs[0].slice(0, 300));
      if (int(6) === 0) add();
    }
  } catch (e) { if (e !== bad) { const k = "threw " + String(e.message).slice(0, 80); if (!wrong[k]) console.log("seed", seed, e.stack.split("\n").slice(0, 4).join("\n")); wrong[k] = (wrong[k] || 0) + 1; } }
  readers.forEach((r) => r.off()); H.forEach(({ h }) => h.destroy());
}
console.log(`${programs} programs, ${steps} steps, wrong: ${JSON.stringify(wrong)}`);
