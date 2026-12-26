// Random programs for history and for two tabs, without a browser. node tests/merge.mjs [rounds]
// It bundles the library, gives it a small localStorage, and compares with a model.
import { createRequire } from "node:module";
import { join } from "node:path";
import assert from "node:assert/strict";

const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const lib = join(import.meta.dirname, "../lib");
const code = (
  await build({
    stdin: { contents: `export * from "./index.ts"; export { flush, merge } from "./state.ts";`, resolveDir: lib, loader: "ts" },
    bundle: true, format: "esm", write: false,
  })
).outputFiles[0].text;
// Two copies of the module are two tabs.
let copy = 0;
const load = () => import("data:text/javascript," + encodeURIComponent(code + `\n// ${copy++}`));

const storage = new Map();
let listeners = [];
let tab = 0;
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem(key, value) {
    if (storage.get(key) === value) return;
    storage.set(key, value);
    for (const [other, listen] of listeners) if (other !== tab) later.push(() => ((tab = other), listen({ key, newValue: value })));
  },
};
const later = [];
globalThis.addEventListener = (type, listen) => listeners.push([tab, listen]);

let seed = Number(process.argv[3] ?? 1);
const random = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
const copyOf = (data) => JSON.parse(JSON.stringify(data));
let id = 0;
const change = (lib, list) => {
  const item = list[random(list.length)];
  const what = random(5);
  if (what === 0 || !item) list.splice(random(list.length + 1), 0, { id: `i${id++}`, name: "new", tags: [], place: { x: 1 } });
  else if (what === 1) item.name = `n${id++}`;
  else if (what === 2) lib.remove(list, item);
  else if (what === 3) lib.move(list, item, random(2) ? 1 : -1);
  else random(2) ? item.tags.push(id++) : (item.place.x = id++);
};
const start = (lib) => ({ list: lib.listOf({ id: "", name: "", tags: lib.listOf(0), place: { x: 0 } }) });
const rounds = Number(process.argv[2] ?? 300);

// 1. One tab: undo and redo give exactly the earlier states, and keep the objects.
const one = await load();
for (let round = 0; round < rounds; round++) {
  listeners = [];
  const data = one.state(start(one));
  const steps = one.history(data);
  const model = [copyOf(data)];
  let at = 0;
  for (let i = 0; i < 40; i++) {
    const what = random(3);
    const before = new Map(data.list.map((item) => [item.id, item]));
    if (what === 1 && at > 0) (steps.undo(), at--);
    else if (what === 2 && at < model.length - 1) (steps.redo(), at++);
    else {
      change(one, data.list);
      one.flush();
      const now = copyOf(data);
      if (JSON.stringify(now) !== JSON.stringify(model[at])) (model.splice(at + 1), model.push(now), at++);
    }
    assert.deepEqual(copyOf(data), model[at]);
    assert.equal(steps.canUndo, at > 0);
    assert.equal(steps.canRedo, at < model.length - 1);
    for (const item of data.list) if (before.has(item.id)) assert.equal(item, before.get(item.id), "same object");
  }
}
console.log(`undo and redo: ${rounds} programs with 40 steps are right`);

// 2. Two tabs that see each change at once: both always show the same, and undo in one never takes away
//    an item that the other has added.
let undone = 0;
for (let round = 0; round < rounds / 10; round++) {
  storage.clear();
  listeners = [];
  const tabs = [];
  for (tab = 0; tab < 2; tab++) {
    const lib = await load();
    const data = lib.saved("list", start(lib));
    tabs.push({ lib, data, steps: lib.history(data), added: new Set() });
  }
  const settle = () => {
    for (const [i, { lib }] of tabs.entries()) ((tab = i), lib.flush());
    while (later.length) {
      later.shift()();
      for (const [i, { lib }] of tabs.entries()) ((tab = i), lib.flush());
    }
  };
  for (let i = 0; i < 30; i++) {
    tab = random(2);
    const me = tabs[tab], other = tabs[1 - tab];
    const ids = () => new Set(me.data.list.map((item) => item.id));
    const before = ids();
    if (random(3) === 0) {
      const mine = me.added;
      if (me.steps.canUndo) undone++;
      me.steps.undo();
      for (const gone of before) if (!ids().has(gone)) assert(mine.has(gone), "undo took away what the other tab added");
    } else {
      change(me.lib, me.data.list);
      for (const now of ids()) if (!before.has(now)) me.added.add(now);
    }
    settle();
    assert.deepEqual(copyOf(me.data), copyOf(other.data), "both tabs show the same");
    assert.deepEqual(JSON.parse(storage.get("list") ?? '{"list":[]}'), copyOf(me.data), "and it is saved");
  }
}
console.log(`two tabs: ${rounds / 10} programs with 30 steps are right, ${undone} times undo`);

// 3. What an older version of the app has saved gets the new fields, and what is damaged is left out and kept aside.
{
  storage.clear();
  listeners = [];
  const old = JSON.stringify({ list: [{ id: "a", name: "A" }, { id: 5, name: "B" }, "cut"] });
  storage.set("trip", old);
  const { saved, listOf, flush } = await load();
  const trip = saved("trip", { list: listOf({ id: "", name: "", packed: false }), theme: "light" });
  assert.deepEqual(copyOf(trip), { list: [{ id: "a", name: "A", packed: false }], theme: "light" });
  assert.equal(storage.get("trip:damaged"), old);
  trip.list[0].packed = true;
  flush();
  assert.equal(JSON.parse(storage.get("trip")).list[0].packed, true);
  console.log("saved: new fields are filled in, damaged items are left out, and a copy stays");
}
