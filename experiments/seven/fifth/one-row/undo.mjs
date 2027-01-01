// node undo.mjs <dist> [seconds] [first] [opts]: rows in two or three stores, a history on one (and one on another). 1: undo goes back exactly to what this store showed before, as long as no row left the store. 2: undo in A changes no row that is not in A before or after
const [, , D, seconds = 15, from = 1, O = "{}"] = process.argv, o = { leave: 0, two: 0, inner: 0, ...JSON.parse(O) }; const { store, onUpdate, flush, json } = await import(D + "/index.js"), { history } = await import(D + "/history.js");
let a = 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)];
const end = Date.now() + seconds * 1e3, wrong = {}, told = {}; let programs = 0, undos = 0, seed = +from; const J = (s) => JSON.stringify(json(s));
const bad = (what, info) => { wrong[what] = (wrong[what] || 0) + 1; if (!told[what]) told[what] = 1, console.log("seed", seed, what, info); throw bad; };
for (; Date.now() < end; seed++) { a = seed; programs++; let n = 0; const row = (d = 0) => ({ id: ++n, t: "t" + n, tags: [], sub: d < 1 && int(2) ? row(d + 1) : null }), log = [];
  const S = [0, 1, 2].map(() => store({ rows: [row(), row()], sel: null, inner: null })); if (o.inner) S[0].inner = S[1]; flush();
  const order = [...S].sort(() => int(3) - 1); order.forEach((s) => s.rows.forEach((r) => r.sub?.t));
  const A = { s: S[0], h: history(S[0], { maxEntries: 1e3 }), was: [J(S[0])], at: 0 }, all = [A]; if (o.two) all.push({ s: S[1], h: history(S[1], { maxEntries: 1e3 }), was: [J(S[1])], at: 0 });
  const rows = (s) => [...s.rows, s.sel, ...(s.inner ? rows(s.inner) : [])].filter(Boolean).flatMap(function f(r) { return r.sub ? [r, ...f(r.sub)] : [r]; });
  const ever = () => all.forEach((x) => { x.ever ||= new Set(); rows(x.s).forEach((r) => x.ever.add(r.id)); }); ever(); const went = (by) => { ever(); for (const x of all) { const now = J(x.s); if (x === by) continue; if (now !== x.was[x.at]) { x.was.length = ++x.at; x.was.push(now); } } };
  try { for (let step = 0; step < 20; step++) {
    if (int(3)) { for (let w = 1 + int(2); w--; ) { const s = pick(S), r = pick(rows(s)), x = pick(rows(pick(S))), k = int(o.leave ? 11 : 8); log.push([S.indexOf(s), k, r?.id, x?.id].join(" "));
        if (r && k > 2 && k < 8) for (const y of all) if (y.ever.has(r.id) && !rows(y.s).some((z) => z.id === r.id)) y.unsure = 1; if (k === 0 && x) s.sel = x; else if (k === 1) s.rows.push(x || row()); else if (k === 2) s.rows.push(row()); else if (r && k < 6) r.t = "w" + ++n; else if (r && k === 6) r.tags.push("g" + ++n); else if (r && k === 7) r.sub = row(1); else if (k === 8) s.rows.splice(int(3), 1); else if (k === 9) s.sel = null; else if (k === 10) { const [y] = s.rows.splice(0, 1); if (y) pick(S).rows.push(y); } }
      flush(); went(); if (int(8) === 0) json(pick(S)); }
    else { const x = pick(all), undo = int(3); undos++; const others = S.filter((s) => s !== x.s), mine = new Set(rows(x.s).map((r) => r.id)), before = new Map(others.flatMap(rows).map((r) => [r.id, r.t + r.tags])); log.push((undo ? "undo" : "redo") + S.indexOf(x.s));
      const can = undo ? x.h.canUndo : x.h.canRedo; undo ? x.h.undo() : x.h.redo(); const to = Math.max(0, Math.min(x.was.length - 1, x.at + (undo ? -1 : 1)));
      if (!o.leave) { x.at = to; if (!x.unsure && J(x.s) !== x.was[to]) bad("undo gives something else", "\n  is   " + J(x.s).slice(0, 300) + "\n  want " + x.was[to].slice(0, 300) + "\n  " + log.join(" ; ")); went(x); }
      rows(x.s).forEach((r) => mine.add(r.id)); for (const r of others.flatMap(rows)) if (before.has(r.id) && !mine.has(r.id) && before.get(r.id) !== r.t + r.tags) bad("undo changed a row that is only in another store", r.id + " " + before.get(r.id) + " -> " + r.t + "  " + log.slice(-9).join(" ; ")); }
  } } catch (e) { if (e !== bad) { const k = "threw " + String(e.message).slice(0, 80); if (!wrong[k]) console.log("seed", seed, e.stack.split("\n").slice(0, 4).join("\n")); wrong[k] = (wrong[k] || 0) + 1; } }
  all.forEach((x) => x.h.destroy()); }
console.log(`${programs} programs, ${undos} undos, wrong: ${JSON.stringify(wrong)}`);
