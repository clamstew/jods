import { canon, copy, first, loadJods, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { undoable } from "./undo.js";
const { store, json, history } = await loadJods();
let empty = 0; const run = (make, read, seeds) => { let steps = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const r = rng(seed); let id = 0; const next = () => ++id, root = make(first(r, next)), u = undoable(root), log = [canon(read(root))], did = [];
    for (let i = 0; i < 12; i++) { for (let k = r(3) + 1; k--; ) did.push(mutate(u.state, r, next)); if (u.save()) { const now = canon(read(root)); if (now === log.at(-1)) empty++; log.push(now); } }
    let at = log.length - 1; steps += at;
    for (let i = 0; i < 40; i++) { if (r(2)) { if (u.undo()) at--; } else if (u.redo()) at++; must(canon(read(root)) === log[at], "undo", seed, at, did, "\n" + canon(read(root)), "\n" + log[at]); }
  } return steps; };
console.log("plain objects:", run((o) => o, (o) => o, 1000), "steps, undo and redo right"); console.log("jods store:   ", run(store, json, 200), "steps, undo and redo right");
// Someone else writes to the original in between.
console.log(empty, 'of those steps change nothing that shows, such as rows = rows.filter(() => true)'); 
let kept;
for (const skip of [['map', 'all', 'filter'], ['map', 'all'], []]) { kept = 0; globalThis.shown = skip.length < 3;
for (let seed = 1; seed <= 1000; seed++) {
  const r = rng(seed); let id = 0, theirs = 1000; const next = () => ++id, root = first(r, next, 5), start = copy(root), u = undoable(root), added = new Set(), wrote = {}, gone = new Set();
  for (let i = 0; i < 10; i++) {
    let name; const q = rng(seed * 100 + i); const probe = mutate(copy(root), rng(seed * 100 + i), () => 0); if (skip.includes(probe)) continue; // whole new lists: see MOON.md
    name = mutate(u.state, q, next); u.save(); void name;
    const x = root.rows[r(root.rows.length || 1)], what = r(3);
    if (what === 0) { const n = ++theirs; added.add(n); root.rows.splice(r(root.rows.length + 1), 0, { ...row(n), tags: [] }); start.rows.push(copy(root.rows.find((q) => q.id === n))); }
    else if (x && x.id <= 5) { if (what === 1) { x.remote = r(99); wrote[x.id] = x.remote; } else { root.rows.splice(root.rows.indexOf(x), 1); gone.add(x.id); } }
  }
  while (u.undo());
  const want = start.rows.filter((q) => !gone.has(q.id)).map((q) => (q.id in wrote ? { ...q, remote: wrote[q.id] } : q)), sort = (l) => canon([...l].sort((a, b) => a.id - b.id));
  // Rows that both sides edited keep the last foreign value; own edits on foreign rows are undone too.
  if (sort(root.rows) === sort(want)) kept++; else if (!globalThis.shown) { globalThis.shown = 1; console.log(seed, sort(root.rows), "\n", sort(want)); }
}
console.log(`foreign changes in between: ${kept} of 1000 programs end with exactly the foreign changes, without ${skip.join() || 'nothing: all ops'}`); }
{ const s = store({ rows: [row(1), row(2)] }), h = history(s); s.rows[0].label = "mine"; s.rows.unshift({ ...row(9), label: "theirs" }); h.back(); console.log("jods/history, one undo after a foreign insert:", json(s).rows.map((q) => q.label).join(), "(undoes theirs, not mine)"); }
{ const s = store({ rows: [row(1), row(2)] }), u = undoable(s); u.state.rows[0].label = "mine"; u.save(); s.rows.unshift({ ...row(9), label: "theirs" }); u.undo(); console.log("records,      one undo after a foreign insert:", json(s).rows.map((q) => q.label).join()); }
const base = await size(`export { store, json } from "jods"`); console.log("size:", await size(`export * from "./v/rec-undo/undo.js"`), "| jods/history on top of jods:", await size(`export { store, json } from "jods"; export { history } from "jods/history"`) - base);
