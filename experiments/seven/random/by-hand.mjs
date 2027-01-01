import { store, onUpdate, history, record, build, flush, computed } from "./jods.mjs";
let clock = 1.8e12; Date.now = () => ++clock;
const J = (x) => JSON.stringify(x), wire = (t) => JSON.parse(J(t));
const mk = (first) => { const s = store(structuredClone(first)), r = record(s), h = history(s), out = [], me = (ops) => out.push(...ops); r.sides.add(me); return { s, r, h, me, send() { flush(); return wire(out.splice(0)); } }; };
const pass = (a, b) => { const x = a.send(), y = b.send(); b.r.take(x, b.me); a.r.take(y, a.me); };
const is = (label, a, b) => { const x = J(a), y = J(b); console.log((x === y ? "ok   " : "WRONG ") + label + (x === y ? "" : "\n   is   " + x + "\n   not  " + y)); };
const T = (id, title, more) => ({ id, title, done: false, ...more });
{ const f = { tasks: [T(7, "Buy milk"), T(8, "Call Pip")] }, a = mk(f), b = mk(f);
  a.s.tasks.splice(0, 1); flush(); b.s.tasks[0].done = true; pass(a, b);
  is("a removed the row, it is gone on both", [a.s, b.s], [{ tasks: [T(8, "Call Pip")] }, { tasks: [T(8, "Call Pip")] }]);
  a.h.undo(); pass(a, b);
  is("a takes it back: with the tick of b", [a.s, b.s], [0, 0].map(() => ({ tasks: [T(7, "Buy milk", { done: true }), T(8, "Call Pip")] })));
  a.h.redo(); pass(a, b); is("redo", [a.s, b.s], [0, 0].map(() => ({ tasks: [T(8, "Call Pip")] })));
  a.h.undo(); pass(a, b); is("undo again", [a.s, b.s], [0, 0].map(() => ({ tasks: [T(7, "Buy milk", { done: true }), T(8, "Call Pip")] }))); }
{ const f = { title: "Milk", n: 1 }, a = mk(f), b = mk(f);
  a.s.title = "Eggs"; flush(); a.s.n = 2; pass(a, b); b.s.title = "Bread"; pass(a, b);
  a.h.undo(); a.h.undo(); pass(a, b); is("undo leaves what b wrote", [a.s, b.s], [0, 0].map(() => ({ title: "Bread", n: 1 })));
  is("nothing left", [a.h.canUndo, a.h.canRedo, a.h.length], [false, true, 2]);
  b.h.undo(); pass(a, b); is("b takes back its own", b.s, { title: "Eggs", n: 1 }); }
{ const f = { rows: [T(1, "one"), T(2, "two"), T(3, "three")], selected: null }, a = mk(f), b = mk(f);
  a.s.selected = a.s.rows[0]; pass(a, b); a.s.selected.done = true; pass(a, b);
  is("one object at two places: each has its own", [a.s, b.s], [0, 0].map(() => ({ rows: f.rows, selected: T(1, "one", { done: true }) })));
  b.s.rows[0].title = "uno"; pass(a, b); is("and stays so", [a.s, b.s], [0, 0].map(() => ({ rows: [T(1, "uno"), T(2, "two"), T(3, "three")], selected: T(1, "one", { done: true }) })));
  a.h.undo(); a.h.undo(); is("undo of the choice and of the tick: nothing is chosen", a.s, { rows: [T(1, "uno"), T(2, "two"), T(3, "three")], selected: null }); }
{ const a = mk({ x: 1, a: { n: 1 } }); a.s.a.self = a.s.a; a.s.x = 2; is("inside of itself: only that is not sent", a.send().map((o) => o.slice(2)), [[["x"], 2]]); is("and it is still there", a.s.a.self === a.s.a, true); }
{ const a = mk({ l1: [T(1, "one"), T(2, "two")], l2: [] }), b = mk({ l1: [T(1, "one"), T(2, "two")], l2: [] }), row = a.s.l1[0]; a.s.l2.push(a.s.l1.shift()); pass(a, b); is("moved to another list: the same object", a.s.l2[0] === row, true); row.done = true; pass(a, b); is("and b has it", b.s, { l1: [T(2, "two")], l2: [T(1, "one", { done: true })] }); a.h.undo(); a.h.undo(); pass(a, b); is("back", [a.s, b.s], [0, 0].map(() => ({ l1: [T(1, "one"), T(2, "two")], l2: [] }))); }
{ const f = { rows: [T(1, "one"), T(2, "two"), T(3, "three")] }, a = mk(f), b = mk(f);
  a.s.rows.unshift(a.s.rows.pop()); flush(); b.s.rows.push(T(4, "four")); pass(a, b);
  is("moved and added", a.s.rows.map((r) => r.id), [3, 1, 2, 4]); a.h.undo(); pass(a, b); is("only the move goes back", [a.s.rows.map((r) => r.id), b.s.rows.map((r) => r.id)], [[1, 2, 3, 4], [1, 2, 3, 4]]);
  b.h.undo(); pass(a, b); is("b's row goes", [a.s, b.s], [f, f]); b.h.redo(); a.h.redo(); pass(a, b); is("both again", [a.s.rows.map((r) => r.id), b.s.rows.map((r) => r.id)], [[3, 1, 2, 4], [3, 1, 2, 4]]); }
{ const f = { user: { name: "Pip" } }, a = mk(f), b = mk(f); a.s.user.name = "Ann"; pass(a, b); delete b.s.user; pass(a, b); a.h.undo(); const ops = a.send();
  is("undo inside of what b deleted: nobody can see that, so it changes nothing", ops.map((o) => o.slice(2)), []); b.r.take(ops, b.me); b.h.undo(); pass(a, b); is("b takes it back: with what a did in it", [a.s, b.s], [0, 0].map(() => ({ user: { name: "Ann" } }))); }
{ const f = { rows: [T(1, "one", { tags: [] }), T(2, "two")] }, a = mk(f), b = mk(f); b.s.rows[1].title = "two by b"; flush(); b.s.rows[0].title = "one by b"; flush(); b.s.rows[0].tags.push("urgent"); pass(a, b); a.s.rows.splice(0, 1); pass(a, b); b.h.undo(); pass(a, b);
  is("b worked in a row that a deleted, and presses undo once: what b can see goes back", [a.s, b.s], [0, 0].map(() => ({ rows: [T(2, "two")] }))); a.h.undo(); pass(a, b); is("a takes the row back: with all that b did in it", [a.s, b.s], [0, 0].map(() => ({ rows: [T(1, "one by b", { tags: ["urgent"] }), T(2, "two")] }))); b.h.redo(); pass(a, b); is("b does the other one again, and nothing else changes", b.s, { rows: [T(1, "one by b", { tags: ["urgent"] }), T(2, "two by b")] }); }
{ const due = new Date(5e11), files = new Map([[1, 2]]), f = { rows: [{ id: 1, due, files }] }, a = mk({ rows: [] }); a.s.rows.push({ id: 1, due, files }); flush(); const row = a.s.rows[0]; a.s.rows = []; flush(); a.h.undo();
  is("the same Date and the same Map", [a.s.rows[0].due === due, a.s.rows[0].files === files], [true, true]); }
{ const f = { a: 1 }, a = mk(f), b = mk(f); a.s.b = { c: 1 }; delete a.s.a; pass(a, b); is("keys", b.s, { b: { c: 1 } }); a.h.undo(); pass(a, b); is("back", [a.s, b.s], [f, f]); }
{ const f = { items: [T(1, "a", { price: 2 })], total: 0 }, a = mk(f), b = mk(f), sum = (s) => onUpdate(s, () => (s.total = s.items.reduce((n, i) => n + i.price, 0))); sum(a.s); sum(b.s); pass(a, b);
  a.s.items.push(T(2, "b", { price: 3 })); pass(a, b); is("a sum in a subscriber", [b.s.total, b.h.canUndo], [5, true]); }
