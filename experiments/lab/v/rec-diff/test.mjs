import { canon, copy, first, loadJods, ms, must, mutate, rng, row, size } from "../../records-kit.mjs"; import { apply, assign, diff, invert } from "./diff.js";
let changes = 0, recs = 0;
for (let seed = 1; seed <= 3000; seed++) {
  const r = rng(seed); let id = 0; const next = () => ++id, a = first(r, next), b = copy(a); for (let i = r(6) + 1; i--; changes++) mutate(b, r, next);
  const d = JSON.parse(JSON.stringify(diff(a, b))), t = apply(copy(a), d); recs += d.length;
  must(canon(t) === canon(b), "apply", seed, canon(a), canon(b), canon(t), d); must(canon(apply(t, invert(d))) === canon(a), "invert", seed, canon(a), canon(t));
}
console.log(`3000 random pairs: apply and invert are right. ${changes} writes, ${recs} records`);
console.log("size: diff", await size(`export { diff } from "./v/rec-diff/diff.js"`), "diff+apply+invert+assign", await size(`export * from "./v/rec-diff/diff.js"`));
// What an agent's habit costs in jods, and what the diff saves
const { store, json, onUpdate, batch, computed } = await loadJods();
const big = () => Array.from({ length: 1000 }, (_, i) => row(i + 1));
for (const how of ["map over the store, replace", "map over a snapshot, replace", "map over the store, assign", "map over a snapshot, assign"]) {
  const s = store({ items: big() }), same = s.items.map((q) => q); let runs = 0, rows = 0;
  onUpdate(s, () => { runs++; }); const fx = same.slice(0, 1000).map((_, i) => onUpdate(s, () => { rows++; void same[i].done; }));
  let cells = 0; const cs = same.map((_, i) => computed(() => { cells++; return s.items[i]?.done; })); cs.forEach((c) => c());
  const flip = (l) => l.map((q) => (q.id === 500 ? { ...q, done: !q.done } : q)), now = json(s).items; runs = rows = cells = 0; const t = performance.now(), next = flip(how.includes("snapshot") ? now : s.items);
  if (how.endsWith("replace")) s.items = next; else batch(s, () => assign(s, "items", next, now));
  const took = performance.now() - t; await new Promise((d) => setTimeout(d, 5));
  console.log(how.padEnd(30), "rows that kept their identity:", same.filter((q, i) => s.items[i] === q).length, "of 1000, onUpdate readers run:", rows, "computeds run:", (cs.forEach((c) => c()), cells), "ms", took.toFixed(2)); fx.forEach((f) => f?.());
}
const a = big(), shared = a.map((q) => (q.id === 500 ? { ...q, n: 1 } : q)), deep = copy(shared), rev = [...a].reverse(), swap = [...a]; [swap[1], swap[998]] = [swap[998], swap[1]];
for (const [n, b] of Object.entries({ "one row, rest shared": shared, "one row, all copies": deep, reverse: rev, swap, "sort by n": [...a].sort((x, y) => (x.id * 7919) % 1000 - (y.id * 7919) % 1000), empty: [], "new ids": copy(a).map((q) => ({ ...q, id: q.id + 5000 })) })) console.log(n.padEnd(22), "records", String(diff(a, b).length).padStart(5), "ms", ms(() => diff(a, b)));
// Where it is wrong
const say = (name, a, b) => console.log("WRONG?", name.padEnd(30), JSON.stringify(diff({ i: a }, { i: b }).map(({ o, b, ...q }) => q)).slice(0, 190));
const [x, y, z] = [{ id: 1, t: "a" }, { id: 2, t: "b" }, { id: 3, t: "c" }];
say("two rows with one id", [x, y], [x, y, { id: 2, t: "copy" }]); say("index as id, first removed", [{ id: 0, t: "a" }, { id: 1, t: "b" }, { id: 2, t: "c" }], [{ id: 0, t: "b" }, { id: 1, t: "c" }]);
say("rows without id", [{ t: "a" }, { t: "b" }], [{ t: "b" }]); say("id 1 becomes id '1'", [x], [{ ...x, id: "1" }]); say("a temporary id gets a real one", [x], [{ ...x, id: 99 }]);
const base = { i: [x, y, z] }, mine = diff(base, { i: [x, z] }), other = diff(base, { i: [x, { ...y, t: "edited" }, z] });
console.log("WRONG? stale copy: another change came in between, then the agent's array is written:", JSON.stringify(apply(copy(base), other).i), "->", JSON.stringify(assign(apply(copy(base), other), "i", [{ ...x, t: "A" }, y, z]).i), "| diff against the array it started from:", JSON.stringify(apply(apply(copy(base), other), diff(base, { i: [{ ...x, t: "A" }, y, z] })).i));
void mine;
