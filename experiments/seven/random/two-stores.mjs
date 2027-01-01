// Rows that are in several stores at the same time, at random: who reads hears of every change, and the same row is the same object.
//   node two-stores.mjs <dist> [seconds] [first]
const [, , D, seconds = 20, from = 1] = process.argv; const { store, onUpdate, flush, json } = await import(D + "/index.js"), { history } = await import(D + "/history.js");
let a = 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)];
const end = Date.now() + seconds * 1e3, wrong = {}; let programs = 0, steps = 0, told = 0, seed = +from;
const bad = (what, info) => { wrong[what] = (wrong[what] || 0) + 1; if (told++ < 3) console.log("seed", seed, what, info); throw bad; };
for (; Date.now() < end; seed++) {
  a = seed; programs++; let n = 0; const row = (d = 0) => ({ id: ++n, t: "t" + n, tags: int(2) ? ["x" + n] : [], sub: d < 2 && int(2) ? row(d + 1) : null, rows: d < 1 && int(3) ? [row(d + 1)] : [] });
  const S = Array.from({ length: 2 + int(2) }, () => store({ rows: [row(), row()], sel: null, map: {} })), log = [];
  const rowsOf = (s, out = [], seen = new Set()) => { const go = (r) => { if (!r || seen.has(r)) return; seen.add(r); out.push(r); go(r.sub); r.rows.forEach(go); }; s.rows.forEach(go); go(s.sel); Object.values(s.map).forEach(go); return out; };
  // Readers: each remembers what it saw
  const readers = [], add = () => { const s = pick(S), i = S.indexOf(s), k = int(6), at = int(3);
    const see = [() => s.sel?.t, () => s.sel?.sub?.t + "|" + s.sel?.tags.join(), () => s.rows.map((r) => r.t + r.tags.length + (r.sub?.t ?? "")).join(), () => s.rows[at]?.rows.map((r) => r.t).join(), () => Object.keys(s.map) + "|" + Object.values(s.map).map((r) => r?.t), () => JSON.stringify(json(s))][k];
    const r = { i, k, see, seen: undefined, runs: 0 }; r.off = onUpdate(s, () => { r.seen = see(); r.runs++; }); readers.push(r); };
  for (let i = 0; i < 6; i++) add();
  const h = int(2) ? history(S[0], { maxEntries: 1000 }) : 0, first = JSON.stringify(json(S[0]));
  try {
    for (let step = 0; step < 25; step++) {
      steps++;
      for (let w = 1 + int(3); w--; ) {
        const s = pick(S), all = rowsOf(s), r = pick(all), other = pick(rowsOf(pick(S))), k = int(15), i = S.indexOf(s);
        // A row inside of itself is another topic
        const has = (x, y, seen = new Set()) => x && !seen.has(x) && (x === y || (seen.add(x), has(x.sub, y, seen) || x.rows.some((z) => has(z, y, seen))));
        log.push([i, k, r?.id, other?.id].join(" "));
        if (k === 14) { const x = row(), to = pick(S); s.rows.push(x); to.sel = x; rowsOf(to); rowsOf(s); } /* shown on the page. One that is only saved from a place deep in the store, and never shown, is not followed */ else if (k === 0) s.sel = other || null; else if (k === 1) s.sel = null; else if (k === 2) s.rows.push(other || row()); else if (k === 3 && s.rows.length) s.rows.splice(int(s.rows.length), 1); else if (k === 4) s.map["k" + int(3)] = other || null; else if (k === 5) delete s.map["k" + int(3)];
        else if (r) { if (k < 9) r.t = "w" + ++n; else if (k === 9) r.tags.push("g" + ++n); else if (k === 10) r.tags = ["n" + ++n]; else if (k === 11 && other && !has(other, r)) r.sub = other; else if (k === 12 && other && !has(other, r)) r.rows.push(other); else if (k === 13) { const [x] = r.rows.splice(0, 1); if (x) { x.t = "moved" + ++n; pick(S).rows.push(x); } } }
      }
      if (h && int(5) === 0) { log.push("undo"); int(3) ? h.undo() : h.redo(); }
      flush();
      for (const r of readers) { const now = r.see(); if (now !== r.seen) bad("reader " + r.k + " shows something old", "\n  store " + r.i + " saw " + String(r.seen).slice(0, 200) + "\n  now      " + String(now).slice(0, 200) + "\n  " + log.slice(-6).join(" ; ")); }
      const by = new Map(); for (const s of S) for (const r of rowsOf(s)) { const was = by.get(r.id); if (was && was !== r) bad("one row, two objects", r.id + " " + log.slice(-4).join(" ; ")); by.set(r.id, r); }
      if (int(6) === 0) add();
    }
  } catch (e) { if (e !== bad) { const k = "threw " + String(e.message).slice(0, 80); if (!wrong[k]) console.log("seed", seed, e.stack.split("\n").slice(0, 4).join("\n")); wrong[k] = (wrong[k] || 0) + 1; } }
  readers.forEach((r) => r.off()); if (h) h.destroy();
}
console.log(`${programs} programs, ${steps} steps, wrong: ${JSON.stringify(wrong)}`);
