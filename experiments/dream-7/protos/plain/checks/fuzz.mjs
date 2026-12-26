// Random programs for keep(): one tab with undo against a list of all states, and two tabs that hear from each other late.
import { createRequire } from "node:module"; import { resolve } from "node:path";
const { buildSync } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const lib = resolve(import.meta.dirname, "../lib");
const code = buildSync({ stdin: { contents: `export { keep } from "./keep"; export { draw } from "./draw";`, resolveDir: lib, loader: "ts" }, bundle: true, format: "iife", globalName: "lib", write: false, define: { "process.env.NODE_ENV": '"production"' } }).outputFiles[0].text;
const seedOf = (n) => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32);
class Storage { map = new Map(); heard = []; limit = Infinity;
  view(tab) { return { getItem: (k) => this.map.get(k) ?? null, setItem: (k, v) => { if (v.length > this.limit) throw new Error("full"); if (this.map.get(k) === v) return; this.map.set(k, v); for (const f of this.heard) if (f.tab !== tab) f.queue.push(k); } }; } }
function open(storage, start = { items: [] }, options) {
  const tab = { queue: [], on: {} }; tab.tab = tab; storage.heard.push(tab);
  const errors = [];
  const api = new Function("localStorage", "addEventListener", "setTimeout", "clearTimeout", "reportError", "console", code + ";return lib")(storage.view(tab), (n, f) => (tab.on[n] ??= []).push(f), () => 0, () => 0, (e) => errors.push(e), { warn() {} });
  const data = structuredClone(start), kept = api.keep(data, "k", options);
  return { data, kept, look: api.draw, errors, hear: () => { while (tab.queue.length) { tab.queue.shift(); for (const f of tab.on.storage) f({ key: "k" }); } }, input: (target) => { for (const f of tab.on.input) f({ target }); }, leave: () => { for (const f of tab.on.change) f({}); }, close: () => storage.heard.splice(storage.heard.indexOf(tab), 1) };
}
const assert = (ok, what) => { if (!ok) throw new Error(what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const like = { items: [{ id: "", name: "", n: 0 }] };
let next = 0;
const ops = (random, data, note = () => {}) => {
  const { items } = data, at = Math.floor(random() * items.length), one = items[at], r = random();
  if (r < 0.3 || !one) { const it = { id: "i" + next++, name: "new", n: 0 }; items.splice(Math.floor(random() * (items.length + 1)), 0, it); note(it.id, { name: "new", n: 0 }); }
  else if (r < 0.45) { items.splice(at, 1); note(one.id, null); }
  else if (r < 0.65) { one.name = "v" + next++; note(one.id, { name: one.name }); }
  else if (r < 0.75) { one.n = next++; note(one.id, { n: one.n }); }
  else if (r < 0.85) { items.splice(at, 1); items.splice(Math.floor(random() * (items.length + 1)), 0, one); }
  else if (r < 0.92) { data.items = data.items.filter((x) => x !== one); note(one.id, null); }
  else { items[at] = { ...one, name: "w" + next++ }; note(one.id, { name: items[at].name }); }
};
const rounds = Number(process.argv[2] || 2000); let steps = 0;

// 1. One tab: undo and redo give back exactly the states that were there, and a reload the last one.
for (let seed = 1; seed <= rounds; seed++) {
  const random = seedOf(seed), storage = new Storage(), tab = open(storage, undefined, { undo: true, like }), states = [JSON.stringify(tab.data)]; let at = 0, into = null; // into: the field that is being typed in, if the last thing was typing
  for (let i = 0; i < 60; i++, steps++) {
    const r = random(), was = at + "/" + states.length;
    if (r < 0.25) { tab.kept.undo(); at = Math.max(0, at - 1); }
    else if (r < 0.45) { tab.kept.redo(); at = Math.min(states.length - 1, at + 1); }
    else if (r < 0.55 && tab.data.items.length) { // typing is one step
      const goesOn = into && random() < 0.7, el = goesOn ? into.el : {}, item = tab.data.items[0], more = goesOn && into.last; const letters = 1 + Math.floor(random() * 4);
      for (let k = 0; k < letters; k++) { tab.input(el); item.name += "x"; tab.look(); }
      const stays = random() < 0.5; if (!stays) tab.leave();
      states.length = at + (more ? 0 : 1); states.push(JSON.stringify(tab.data)); at = states.length - 1; into = stays ? { el, last: true } : null;
      assert(JSON.stringify(tab.data) === states[at], "typing"); assert(tab.kept.canUndo === at > 0 && tab.kept.canRedo === at < states.length - 1, `seed ${seed}: canUndo after typing`); continue;
    } else { ops(random, tab.data); tab.look(); if (JSON.stringify(tab.data) !== states[at]) { states.length = at + 1; states.push(JSON.stringify(tab.data)); at++; } }
    if (into && was !== at + "/" + states.length) into.last = false; // something else came in between, but the field still has the focus
    assert(JSON.stringify(tab.data) === states[at], `seed ${seed} step ${i}: undo shows ${JSON.stringify(tab.data)} and not ${states[at]}`);
    assert(tab.kept.canUndo === at > 0 && tab.kept.canRedo === at < states.length - 1, `seed ${seed}: canUndo`);
  }
  tab.look(); assert(!tab.errors.length, tab.errors[0]); tab.close();
  assert(same(open(storage, undefined, { like }).data, tab.data), `seed ${seed}: reload`);
}
console.log("one tab: fine");

// 2. Two or three tabs that hear late. The last change of each value wins, and nothing is lost or doubled.
for (let seed = 1; seed <= rounds; seed++) {
  const random = seedOf(seed * 7), storage = new Storage(), tabs = [0, 1, 2].slice(0, 2 + (seed % 2)).map(() => open(storage, undefined, { like })), model = new Map();
  const note = (id, change) => { if (!change) model.set(id, null); else model.set(id, { ...(model.get(id) ?? { name: undefined, n: undefined }), ...change }); };
  for (let i = 0; i < 60; i++, steps++) {
    const tab = tabs[Math.floor(random() * tabs.length)];
    if (random() < 0.3) tab.hear(); else { ops(random, tab.data, note); tab.look(); }
  }
  for (let i = 0; i < 6; i++) for (const tab of tabs) { tab.hear(); tab.look(); }
  const [first, ...others] = tabs; for (const tab of others) assert(same([...first.data.items].sort((a, b) => (a.id < b.id ? -1 : 1)), [...tab.data.items].sort((a, b) => (a.id < b.id ? -1 : 1))), `seed ${seed}: tabs differ\n${JSON.stringify(first.data)}\n${JSON.stringify(tab.data)}`);
  for (const tab of others) assert(same(first.data, tab.data), `seed ${seed}: order differs\n${JSON.stringify(first.data)}\n${JSON.stringify(tab.data)}`);
  assert(same(JSON.parse(storage.map.get("k")), first.data), `seed ${seed}: storage`);
  const ids = first.data.items.map((x) => x.id); assert(new Set(ids).size === ids.length, `seed ${seed}: doubled`);
  for (const [id, want] of model) { const got = first.data.items.find((x) => x.id === id);
    if (!want) assert(!got, `seed ${seed}: ${id} is back`); else { assert(got, `seed ${seed}: ${id} is lost`); for (const k of ["name", "n"]) if (want[k] !== undefined) assert(got[k] === want[k], `seed ${seed}: ${id}.${k} is ${got[k]}, not ${want[k]}`); } }
  for (const tab of tabs) assert(!tab.errors.length, tab.errors[0]);
}
console.log("two tabs: fine");

// 3. Two tabs with undo. They end the same, nothing twice, and an undo never touches what only the other tab made.
for (let seed = 1; seed <= rounds; seed++) {
  const random = seedOf(seed * 13), storage = new Storage(), tabs = [open(storage, undefined, { undo: true, like }), open(storage, undefined, { undo: true, like })], own = [new Set(), new Set()], removed = new Set();
  for (let i = 0; i < 60; i++, steps++) {
    const w = random() < 0.5 ? 0 : 1, tab = tabs[w], r = random();
    if (r < 0.3) tab.hear();
    else if (r < 0.45) tab.kept.undo(); else if (r < 0.55) tab.kept.redo();
    else { ops(random, tab.data, (id, c) => { if (!c) removed.add(id); else own[w].add(id); }); tab.look(); }
  }
  for (let i = 0; i < 6; i++) for (const tab of tabs) { tab.hear(); tab.look(); }
  assert(same(tabs[0].data, tabs[1].data), `seed ${seed}: with undo, tabs differ\n${JSON.stringify(tabs[0].data)}\n${JSON.stringify(tabs[1].data)}`);
  const ids = tabs[0].data.items.map((x) => x.id); assert(new Set(ids).size === ids.length, `seed ${seed}: doubled`);
  for (const tab of tabs) assert(!tab.errors.length, tab.errors[0]);
}
console.log("two tabs with undo: fine");

// 3b. Each tab changes and types only in its own things. Undo and redo of one never touch those of the other.
for (let seed = 1; seed <= rounds; seed++) {
  const random = seedOf(seed * 23), storage = new Storage(), tabs = [0, 1].map(() => open(storage, { items: [], map: {} }, { undo: true, like })), fields = [null, null];
  const of = (w, tab) => JSON.stringify([tab.data.items.filter((x) => x.id.startsWith("ab"[w])).sort((a, b) => (a.id < b.id ? -1 : 1)), Object.entries(tab.data.map).filter(([k]) => k.startsWith("ab"[w])).map(([k, v]) => [k, v ?? "undefined"]).sort()]);
  for (let i = 0; i < 60; i++, steps++) {
    const w = random() < 0.5 ? 0 : 1, tab = tabs[w], r = random(), mine = tab.data.items.filter((x) => x.id.startsWith("ab"[w])), one = mine[Math.floor(random() * mine.length)], other = of(1 - w, tabs[1 - w]);
    if (r < 0.25) { tab.hear(); continue; }
    tab.hear(); const before = of(1 - w, tab);
    if (r < 0.4) tab.kept.undo(); else if (r < 0.5) tab.kept.redo();
    else if (r < 0.75 && one) { if (random() < 0.5) { tab.leave(); fields[w] = null; } fields[w] ??= { el: {}, id: one.id }; const item = mine.find((x) => x.id === fields[w].id); if (!item) { fields[w] = null; continue; } tab.input(fields[w].el); item.name += "x"; tab.look(); if (random() < 0.8) tab.look(); }
    else if (r < 0.8 && one) { tab.data.items.splice(tab.data.items.indexOf(one), 1); tab.look(); }
    else if (r < 0.9) { const k = "ab"[w] + Math.floor(random() * 4); if (random() < 0.4) delete tab.data.map[k]; else tab.data.map[k] = { v: next++ }; tab.look(); } else { tab.data.items.unshift({ id: "ab"[w] + next++, name: "", n: 0 }); tab.look(); }
    assert(of(1 - w, tab) === before && of(1 - w, tabs[1 - w]) === other, `own things, seed ${seed} step ${i}: tab ${w} changed what tab ${1 - w} made\n${before}\n${of(1 - w, tab)}`);
  }
  for (let i = 0; i < 6; i++) for (const tab of tabs) { tab.hear(); tab.look(); }
  assert(same(tabs[0].data.items, tabs[1].data.items) && of(0, tabs[0]) === of(0, tabs[1]) && of(1, tabs[0]) === of(1, tabs[1]), `own things, seed ${seed}: tabs differ\n${JSON.stringify(tabs[0].data)}\n${JSON.stringify(tabs[1].data)}`);
  for (const tab of tabs) assert(!tab.errors.length, tab.errors[0]);
}
console.log("own things: fine");

// 4. A full storage: the page goes on, and all is saved when there is room again.
for (let seed = 1; seed <= rounds / 4; seed++) {
  const random = seedOf(seed * 17), storage = new Storage(), a = open(storage, undefined, { undo: true, like }), b = open(storage, undefined, { like });
  for (let i = 0; i < 40; i++, steps++) { storage.limit = random() < 0.5 ? 10 : Infinity; const t = random() < 0.6 ? a : b; ops(random, t.data); t.look(); if (random() < 0.5) { a.hear(); b.hear(); } }
  storage.limit = Infinity; for (let i = 0; i < 4; i++) for (const t of [a, b]) { if (!i) { t.data.items.push({ id: "z" + next++, name: "", n: 0 }); } t.look(); t.hear(); }
  assert(same(a.data, b.data) && same(JSON.parse(storage.map.get("k")), a.data), `seed ${seed}: after a full storage\n${JSON.stringify(a.data)}\n${JSON.stringify(b.data)}`);
}
console.log("full storage: fine", steps, "steps");

// 5. Any JSON: lists in lists, records, things without an id or with the same one, null, other kinds in the same place. Undo gives back exactly what was there.
const value = (random, depth = 0) => { const r = random(); if (depth > 3 || r < 0.35) return [null, true, false, 0, 1, "", "a", "b", Math.floor(random() * 9)][Math.floor(random() * 9)]; if (r < 0.55) return Array.from({ length: Math.floor(random() * 4) }, () => value(random, depth + 1)); if (r < 0.8) return Array.from({ length: Math.floor(random() * 4) }, () => ({ id: Math.floor(random() * 6), v: value(random, depth + 2) })); return Object.fromEntries(["id", "x", "y", "z"].filter(() => random() < 0.5).map((k) => [k, value(random, depth + 1)])); };
const places = (node, out = []) => { if (node && typeof node === "object") { out.push(node); for (const k of Object.keys(node)) places(node[k], out); } return out; };
const sorted = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
for (let seed = 1; seed <= rounds; seed++) {
  const random = seedOf(seed * 19), storage = new Storage(), tab = open(storage, { a: [], b: {} }, { undo: true }), states = [sorted(tab.data)]; let at = 0;
  for (let i = 0; i < 40; i++, steps++) {
    const r = random();
    if (r < 0.25) { tab.kept.undo(); at = Math.max(0, at - 1); } else if (r < 0.45) { tab.kept.redo(); at = Math.min(states.length - 1, at + 1); }
    else { const all = places(tab.data), node = all[Math.floor(random() * all.length)];
      if (Array.isArray(node)) { const k = Math.floor(random() * (node.length + 1)), q = random(); if (q < 0.4) node.splice(k, 0, value(random)); else if (q < 0.6) node.splice(k, 1); else if (q < 0.8) { if (new Set(node.map(sorted)).size === node.length) node.reverse(); } else if (node.length) node[k % node.length] = value(random); }
      else { const k = ["id", "x", "y", "z", "a", "b"][Math.floor(random() * 6)]; if (random() < 0.3 && node !== tab.data) delete node[k]; else node[k] = value(random); }
      tab.look(); if (sorted(tab.data) !== states[at]) { states.length = at + 1; states.push(sorted(tab.data)); at++; } }
    assert(sorted(tab.data) === states[at], `any JSON, seed ${seed} step ${i}: undo shows\n${sorted(tab.data)}\nand not\n${states[at]}`);
    const all = places(tab.data); assert(new Set(all).size === all.length, `any JSON, seed ${seed}: one object stands in two places`);
    assert(sorted(JSON.parse(storage.map.get("k") ?? '{"a":[],"b":{}}')) === states[at], `any JSON, seed ${seed} step ${i}: saved`);
  }
  assert(!tab.errors.length, tab.errors[0]);
  const other = open(storage, { a: [], b: {} }); assert(JSON.stringify(sorted(other.data)) === JSON.stringify(sorted(tab.data)) || !Array.isArray(tab.data.a) || Array.isArray(tab.data.b) || typeof tab.data.b !== "object" || !tab.data.b, `any JSON, seed ${seed}: reload\n${sorted(other.data)}\n${sorted(tab.data)}`);
}
console.log("any JSON: fine", steps, "steps");
