import { store, flush, history, onUpdate } from "./lib.mjs"; console.warn = () => {};
const t = (name, right, fn) => { let x; try { x = JSON.stringify(fn()); } catch (e) { x = "THREW " + e.message; } console.log(x === JSON.stringify(right) ? "ok   " : "WRONG", name, x, "right", JSON.stringify(right)); };
t("redo after a turn that adds and deletes a key [canRedo, a after redo]", [true, 2], () => { const s = store({ a: 1 }), h = history(s); s.a = 2; flush(); h.undo(); s.tmp = 1; delete s.tmp; flush(); const c = h.canRedo; h.redo(); return [c, s.a]; });
t("canUndo after it", false, () => { const s = store({ a: 1 }), h = history(s); s.tmp = 1; delete s.tmp; flush(); return h.canUndo; });
t("one Undo takes back the last thing that one sees", 1, () => { const s = store({ a: 1 }), h = history(s); s.a = 2; flush(); s.tmp = 1; delete s.tmp; flush(); h.undo(); return s.a; });
t("board: cells.length = 0; cells.length = 9; undo", ["X", "O", null], () => { const s = store({ cells: ["X", "O", null] }), h = history(s); s.cells.length = 0; s.cells.length = 3; flush(); h.undo(); return s.cells; });
t("50 steps of maxEntries are not used up", 1, () => { const s = store({ a: 1 }), h = history(s, { maxEntries: 3 }); s.a = 2; flush(); for (let i = 0; i < 5; i++) { s.tmp = i; delete s.tmp; flush(); } for (let i = 0; i < 9; i++) h.undo(); return s.a; });
t("the same key as a row id in a map: pending[id] = 1; delete pending[id]", 0, () => { const s = store({ pending: {} }), h = history(s); s.pending.x7 = true; delete s.pending.x7; flush(); return h.length; });
