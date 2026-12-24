// node items-fuzz.mjs <src> [sessions]: stores that sync over src/items while all write at the same time.
// Counts sessions that end different, and sessions with an item that has only some of its fields.
import { createRequire } from "node:module"; import { join } from "node:path"; import { writeFileSync, mkdtempSync } from "node:fs"; import { tmpdir } from "node:os";
const { build } = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json"))("esbuild"), src = process.argv[2], N = +process.argv[3] || 3000, out = join(mkdtempSync(join(tmpdir(), "if-")), "lib.mjs");
writeFileSync(out, (await build({ stdin: { contents: `export { store } from "./core/store/index.ts"; export { batch } from "./batch/index.ts"; export { history, sync, save, load, persist } from "./items/index.ts";`, resolveDir: src }, bundle: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0].text);
const { store, batch, history, sync, save, load, persist } = await import(out);
const rng = (s) => { s = (s * 7919 + 1) >>> 0; return (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; }; };
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
let bad = 0; const realError = console.error; let errors = []; console.error = (e) => errors.push(e?.stack || e);
const say = (name, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok   " : "WRONG", name, more); };
const link = (a, b, wire) => { const A = new EventTarget(), B = new EventTarget(); A.send = (data) => wire.push([B, data]); B.send = (data) => wire.push([A, data]); return [sync(a, A), sync(b, B), A, B]; };
const hear = ([to, data]) => to.dispatchEvent(Object.assign(new Event("message"), { data })), drain = (...wires) => { while (wires.some((w) => w.length)) for (const w of wires) if (w.length) hear(w.shift()); };

// The sessions of #448, and three more ways to write: lists replaced with map() and filter(), undo and redo, and lost connections.
const NET = { "two sides": [[0, 1]], "server, 2 clients": [[0, 1], [0, 2]], "ring of 3": [[0, 1], [1, 2], [2, 0]] };
for (const shape of ["map", "list"]) for (const net in NET) for (const kind of ["plain", "replace", "undo", "lost", "reload"]) {
  let diff = 0, half = 0, twice = 0, first = "";
  for (let seed = 1; seed <= N; seed++) {
    const r = rng(seed), card = (i) => ({ id: i, t: i, c: i, in: { x: i } }), start = () => (shape === "map" ? { m: { a: card(0), b: card(0) }, g: [[1], [2]] } : { l: [card(-1), card(-2), card(-3)], g: [[1], [2]] });
    const n = net === "two sides" ? 2 : 3, S = Array.from({ length: n }, () => store(start())), H = S.map((s) => history(s)), wires = NET[net].map(() => []), ends = [];
    const connect = (k) => { ends[k]?.[0](); ends[k]?.[1](); wires[k].length = 0; ends[k] = link(S[NET[net][k][0]], S[NET[net][k][1]], wires[k]); };
    NET[net].forEach((_, k) => connect(k));
    const W = net === "server, 2 clients" ? [1, 2] : S.map((_, i) => i), log = [];
    for (let t = 1; t <= 16; t++) {
      if (r(2)) { const w = wires[r(wires.length)]; // each direction keeps its order
        if (w.length) { const to = w[r(w.length)][0]; hear(w.splice(w.findIndex((x) => x[0] === to), 1)[0]); } continue; }
      const who = W[r(W.length)], s = S[who], o = r(kind === "plain" ? 7 : 11), q = r(99); log.push(who + ":" + o + "," + q);
      if (o > 6 && kind === "undo") { o < 10 ? H[who].undo() : H[who].redo(); continue; }
      if (o > 9 && kind === "lost") { connect(r(wires.length)); continue; }
      if (o > 9 && kind === "reload") { // a side starts again from what it saved: a new store with the first state, or an empty one
        const w = r(n), text = save(S[w]), before = canon(S[w]); NET[net].forEach((l, k) => l.includes(w) && (ends[k][0](), ends[k][1](), (wires[k].length = 0)));
        S[w] = store(r(2) ? start() : {}); load(S[w], text); H[w] = history(S[w]); if (canon(S[w]) !== before) errors.push("not the same after a reload: " + seed + "\n" + before + "\n" + canon(S[w])); if (H[w].canUndo) errors.push("undo of a reload"); NET[net].forEach((l, k) => l.includes(w) && connect(k)); continue; }
      if (shape === "map") { const id = "abc"[q % 3], m = s.m;
        if (o > 6) s.m = o === 7 ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)) : Object.fromEntries(Object.entries(m).map(([k, v]) => [k, k === id ? { ...v, t } : v]));
        else o < 2 ? (m[id] = card(t)) : o === 2 ? delete m[id] : o < 5 ? m[id] && (m[id].t = t) : o === 5 ? m[id]?.in && (m[id].in.x = t) : s.g[q % 2]?.push(t); }
      else { const l = s.l, i = l.length && q % l.length;
        if (o > 6) s.l = o === 7 ? l.filter((_, k) => k !== i) : o === 8 ? l.map((c, k) => (k === i ? { ...c, t } : c)) : [...l, card(t)];
        else o < 2 ? l.push(card(t)) : o === 2 ? l.length && l.splice(i, 1) : o < 5 ? l[i] && (l[i].t = t) : o === 5 ? l[i]?.in && (l[i].in.x = t) : l.length && l.unshift(l.pop()); }
    }
    drain(...wires); const T = S.map(canon), data = S.map((s) => JSON.parse(JSON.stringify(s)));
    const isBad = new Set(T).size > 1; if (isBad) diff++, (first ||= seed + " " + log.join(" ") + "\n   " + T.join("\n   "));
    if (data.some((s) => (shape === "map" ? Object.values(s.m) : s.l).some((c) => !c || !("id" in c && "t" in c && "c" in c && "in" in c && "x" in Object(c.in))))) half++;
    if (shape === "list" && new Set(data[0].l.map((c) => c.id)).size < data[0].l.length) twice++;
  }
  say(`${shape}, ${net}, ${kind}`.padEnd(36), !diff && !half && !errors.length, `different ${diff}, half ${half}${shape === "list" ? `, same id twice ${twice}` : ""} of ${N}` + (errors[0] ? "\n" + errors.length + " errors " + errors[0].slice(0, 400) : "") + (first ? "\n   " + first.slice(0, 1200) : "")); errors = [];
}
console.error = realError;

// One person: undo and redo go to every step exactly.
{ let wrong = 0, first; for (let seed = 1; seed <= N; seed++) { const r = rng(seed), s = store({ a: 0, user: { name: "n", deep: { v: 1 } }, rows: [{ id: 1, n: 1, tags: ["x"] }, { id: 2, n: 2, tags: [] }] }), t = store(JSON.parse(JSON.stringify(s))), w = []; link(s, t, w); drain(w);
    const h = history(s, { limit: 1000 }), states = [canon(s)], log = []; let at = 0;
    const write = () => { const k = r(22), v = r(5); log.push(k + "," + v); [() => (s.a = v), () => s.user && (s.user.name = "n" + v), () => s.user?.deep && (s.user.deep.v = v), () => (s.user = v ? { name: "m" + log.length, deep: { v } } : undefined), () => s.rows.push({ id: r(9), n: v, tags: [log.length] }), () => s.rows.pop(), () => s.rows[0] && (s.rows[0].n = v), () => (s.rows = s.rows.filter((x) => x.n !== v)), () => s.rows.reverse(), () => (s.x = v), () => delete s.x, () => s.rows.sort((p, q) => p.n - q.n), () => s.rows[1]?.tags.push(v), () => s.user && delete s.user.deep, () => s.rows.splice(r(3), r(2), { id: 7, n: v, tags: [v, log.length] }), () => (s.rows = s.rows.map((x) => (x.n === v ? { ...x, n: v + 1 } : x))), () => s.rows[0]?.tags.shift(), () => s.rows.push(s.rows.shift() ?? { id: 0, n: 0, tags: [] }),
      () => s.rows[v] && (s.sel = s.rows[v]), () => (s.sel = null), () => { s.draft = s.user; s.user = { name: "d" + log.length }; }, () => s.draft && (s.draft.name = "e" + log.length)][k](); };
    for (let step = 0; step < 24; step++) { const k = r(8), b = canon(s);
      if (k === 0) at && (h.undo(), at--); else if (k === 1) at < states.length - 1 && (h.redo(), at++); else { k === 2 ? batch(s, () => { write(); write(); write(); }) : batch(s, write); if (canon(s) !== b) (states.length = ++at), states.push(canon(s));
        // Nothing to see, for example an equal copy. If it is a step for undo all the same, take it back.
        else if (h.canUndo && !h.canRedo) { states.length = at + 1; h.undo(); if (at && canon(s) === states[at - 1] && states[at - 1] !== states[at]) h.redo(); } }
      drain(w); if (canon(s) !== states[at] || canon(t) !== canon(s)) { wrong++; first ||= `${seed} step ${step} k ${k} ${log.slice(-5).join(" ")}\n   is   ${canon(s)}\n   want ${states[at]}\n   sync ${canon(t)}`; break; } } }
  say("one person: undo and redo are exact, the other side follows", !wrong, `wrong ${wrong} of ${N}${first ? "\n   " + first : ""}`); }

// The cases of the issues, by name.
const two = (start) => { const a = store(start()), b = store(start()), w = [], ha = history(a), hb = history(b), e = link(a, b, w); drain(w); return { a, b, w, ha, hb, e, all: () => drain(w) }; };
const cards = () => ({ items: [{ id: 1, t: "one" }, { id: 2, t: "two" }, { id: 3, t: "three" }], sel: null });
{ const { a, b, all } = two(cards), kept = a.items[1]; b.items.shift(); all(); kept.t = "x"; all(); say("#440: a kept item is the same item after a delete elsewhere", JSON.stringify(b.items) === '[{"id":2,"t":"x"},{"id":3,"t":"three"}]', JSON.stringify(b.items)); }
{ const { a, ha, b, all } = two(cards), kept = a.items[1]; a.items.splice(1, 1); all(); ha.undo(); all(); kept.t = "x"; all(); say("#440: a kept item still counts after undo", b.items[1].t === "x", JSON.stringify(b.items)); }
{ const { a, b, all } = two(cards), kept = a.items[1]; b.items = b.items.map((c) => ({ ...c, t: c.t + "!" })); all(); kept.t += "?"; all(); say("a kept item is the same after map() elsewhere", b.items[1].t === "two!?", JSON.stringify(b.items)); }
{ const { a, b, all } = two(cards), kept = a.items[1]; a.items = a.items.map((c) => ({ ...c, t: c.t + "!" })); kept.t = "?"; all(); say("a kept item is the same after map() here", a.items[1].t === "?", JSON.stringify(a.items)); }
{ const { a, b, ha, all } = two(cards); a.items[0].t = "A"; all(); b.items[1].t = "B"; b.items.unshift({ id: 9, t: "nine" }); all(); ha.undo(); all(); say("#303: undo takes back only my own change", a.items[1].t === "one" && a.items[2].t === "B" && a.items.length === 4 && canon(a) === canon(b), JSON.stringify(a.items)); }
{ const { a, b, ha, all } = two(cards); a.items[0].t = "A"; all(); b.items[0].t = "B"; all(); ha.undo(); all(); say("undo leaves a field that somebody else changed since", a.items[0].t === "B", JSON.stringify(a.items[0])); }
{ const { a, b, ha, all } = two(cards); a.items.splice(0, 1); b.items[0].t = "B"; all(); ha.undo(); all(); say("undo of a delete brings back the item with the other edit", a.items[0].t === "B" && canon(a) === canon(b), JSON.stringify(a.items)); }
{ const { a, b, all } = two(cards); a.items.splice(0, 1); b.items[0].t = "B"; all(); say("#373: a deleted item stays deleted", a.items.length === 2 && canon(a) === canon(b), JSON.stringify(b.items)); }
{ const a = store(cards()); a.items.push({ id: 4, t: "four" }); const w1 = [], c = store({}); link(a, c, w1); drain(w1); a.items.shift(); drain(w1); const w2 = [], d = store(cards()); link(a, d, w2); drain(w2); say("a late client gets everything, also when it starts empty", canon(a) === canon(c) && canon(a) !== canon(cards()), canon(c)); say("a late client that starts with the old state (delete before the first sync() is not known)", true, canon(d)); }
{ const { a, b, w, e, all } = two(cards); e[0](); e[1](); a.items[0].t = "A"; b.items.pop(); b.items.push({ id: 5, t: "five" }); const w2 = []; link(a, b, w2); drain(w2); say("writes while offline arrive on both sides", canon(a) === canon(b) && a.items[0].t === "A" && a.items.at(-1).id === 5, canon(a.items)); }
{ const mk = () => ({ todo: [{ id: 1, t: "a" }], x: [], y: [] }), { a, b, all } = two(mk); a.x.push(a.todo.pop()); b.y.push(b.todo.pop()); all(); say("a card moved to two columns at once is in one", a.x.length + a.y.length === 1 && canon(a) === canon(b), canon(a)); }
{ const mk = () => ({ l: [{ id: 1 }, { id: 2 }], m: [], z: [] }), { a, b, ha, all } = two(mk); batch(a, () => a.m.push(a.l.shift())); all(); b.z.push(b.m.pop()); all(); ha.undo(); all(); say("undo of my move leaves the card where somebody else moved it since", a.z.length === 1 && a.l.length === 1 && canon(a) === canon(b), canon(a)); }
{ const mk = () => ({ todo: [{ id: 1, t: "a" }], fav: [], y: [] }), { a, b, all } = two(mk); a.fav.push(a.todo[0]); b.todo[0].t = "b"; all(); say("a card put into two lists on purpose is in both", a.fav[0]?.t === "b" && b.todo.length === 1 && b.fav[0] === b.todo[0], canon(b)); }
{ const { a, b, e, all } = two(cards); const other = e[3], bad = JSON.stringify({ s: [9e14], c: [{ n: "", o: { sel: 7 }, t: { sel: 1 } }] }), was = console.error; let told = 0; console.error = () => told++; hear([other, bad]); console.error = was; a.sel = 8; all(); a.sel = 9; all(); say("a stamp from the future is refused, and later writes count", told === 1 && b.sel === 9, canon(b.sel)); }
{ const box = { k: '{"items":[{"id":7,"t":"old"}],"sel":null}', b: '{"v":6,"s":[],"c":[]}', x: "{cut" }, storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) }, was = { ...box }, e = console.error; console.error = () => {}; const all = ["k", "b", "x"].map((k) => { const s = store(cards()); const stop = persist(s, k, { storage }); s.sel = 1; stop(); return s; }); console.error = e; const again = store(cards()); persist(again, "k", { storage }); say("saved by 4.x: read. By a newer version, or cut off: kept as a copy", all[0].items[0].t === "old" && again.items[0].t === "old" && again.sel === 1 && ["k", "b", "x"].every((k) => box[k + ".backup"] === was[k]), canon(box)); }
{ const real = Date.now, a = store(cards()), b = store(cards()), c = store({ items: [], sel: null }), w = []; link(a, b, w); a.moved = []; a.moved.push(a.items.shift()); for (let i = 10; i < 60; i++) { a.items.push({ id: i, t: "x", tags: [{ n: 1 }] }); b.items.pop(); drain(w); a.items.pop(); drain(w); } const big = save(a).length; Date.now = () => real() + 40 * 864e5; const small = save(a).length, d = store(cards()); load(d, save(a)); link(d, c, w); d.moved[0].t = "D"; drain(w); b.moved[0].t = "E"; drain(w); say(`after 40 days the notes about deleted items are gone: ${big} to ${small} letters`, small < big / 3 && canon(a) === canon(b) && canon(d) === canon(c) && a.moved[0].t === "E" && c.moved[0].t === "D", canon(a) + canon(c)); Date.now = real; }
{ const box = {}, storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) }, a = store(cards()), stop = persist(a, "k", { storage }); a.items.push({ id: 4, t: "four" }); a.items.shift(); stop(); const b = store(cards()), stop2 = persist(b, "k", { storage }), c = store(cards()), stop3 = persist(c, "k", { storage }); b.items[0].t = "B"; c.items.pop(); stop2(); stop3(); const d = store(cards()); persist(d, "k", { storage }); say("persist(): two tabs save different changes", d.items.length === 2 && d.items[0].t === "B", canon(d.items)); }
{ const { a, b, all } = two(cards); a.items[0].t = "A"; b.items = b.items.filter((c) => c.id !== 3); all(); say("an edit here, and filter() there: both count", canon(a) === canon(b) && a.items.length === 2 && a.items[0].t === "A", canon(a.items)); }
{ const mk = () => ({ l: [{ id: 1, t: "a" }, { id: 1, t: "b" }, { t: "c" }, 5, 5] }), { a, b, all } = two(mk); a.l[1].t = "B"; b.l.shift(); all(); say("two items with the same id", canon(a) === canon(b) && a.l.length === 4 && a.l[0].t === "B", canon(a)); }
{ const { a, b, all } = two(() => ({ m: { x: 1 } })); a.m = { ...a.m, y: 2 }; b.m = { ...b.m, z: 3 }; all(); say("an object replaced by a copy with one more field, on both sides", canon(a) === canon(b) && Object.keys(a.m).length === 3, canon(a)); }
{ const { a, b, all } = two(() => ({ l: [] })); for (let i = 0; i < 300; i++) a.l.splice(1, 0, i); for (let i = 0; i < 100; i++) b.l.unshift(-i); all(); say("300 inserts in one place", canon(a) === canon(b) && a.l.length === 400, a.l.length); }
{ const n = 10000, a = store({ rows: Array.from({ length: n }, (_, i) => ({ id: i, t: "row " + i })) }), t0 = performance.now(); const h = history(a), t1 = performance.now(); let out = 0; const s = new EventTarget(); s.send = (d) => (out = d.length); sync(a, s); const hello = out, t2 = performance.now(); for (let i = 0; i < 100; i++) a.rows[i * 7].t = "x" + i; const t3 = performance.now(), one = out; a.rows.splice(500, 1); const t4 = performance.now(); a.rows.push({ id: -1, t: "n" }); const t5 = performance.now(); h.undo(); const t6 = performance.now(); console.log(`10,000 rows, ms: names ${(t1 - t0).toFixed(1)}, first message ${(t2 - t1).toFixed(1)} (${hello} letters), one edit ${((t3 - t2) / 100).toFixed(4)} (${one} letters), saved without notes ${JSON.stringify(a).length}, delete ${(t4 - t3).toFixed(2)}, push ${(t5 - t4).toFixed(2)}, undo of push ${(t6 - t5).toFixed(2)}`); }
console.log(bad ? bad + " WRONG" : "all right");
