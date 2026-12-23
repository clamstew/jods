/**
 * Examples for undo, saving, tabs and wrong calls.
 * Usage: node test/features.test.ts
 */
import assert from "node:assert/strict";
import { store, computed, batch, effect, onUpdate, json, as } from "../src/core.ts";
import { undo } from "../src/undo.ts";
import { persist } from "../src/persist.ts";
import { sync } from "../src/sync.ts";

class FakeStorage {
  m = new Map<string, string>();
  failWrites = false;
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { if (this.failWrites) throw new Error("quota"); this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const todo = () => store({ title: "list", items: [{ id: 1, text: "a", done: false }], prefs: { dark: false } }) as any;

// ---- undo ----
{
  const s = todo();
  const h = undo(s);
  assert.equal(h.canBack, false);
  const first = s.items[0];
  batch(() => { s.title = "x"; s.items.push({ id: 2, text: "b", done: false }); });
  s.items.shift();               // rows move while `first` is held
  first.text = "held";           // write to a row that is no longer in the list
  s.items[0].done = true;
  assert.equal(h.canBack, true);
  h.back(); assert.equal(s.items[0].done, false);
  h.back();                      // the write to the removed row
  h.back(); assert.equal(s.items[0], first, "undo puts back the same object, not a copy");
  assert.equal(first.text, "a");
  h.back(); assert.deepEqual(json(s), json(todo()), "a batch is one step");
  assert.equal(h.canBack, false);
  while (h.forward());
  assert.deepEqual(json(s).items, [{ id: 2, text: "b", done: true }]);
  // A step that someone else has overwritten is skipped, not forced.
  s.title = "mine";
  as("sync", () => { s.title = "theirs"; }); // what a sync peer or another tab does
  h.back();
  assert.equal(s.title, "theirs", "undo does not remove someone else's newer edit");
}

// ---- saving: only changed keys, and nothing read badly is written over ----
{
  const disk = new FakeStorage();
  const a = todo();
  const pa = persist(a, "app", { storage: disk, debounce: 0 });
  a.items[0].done = true;
  assert.deepEqual([...disk.m.keys()].sort(), ["app", "app:items"], "one entry per changed top-level key");
  a.prefs.dark = true;
  // A second tab with stale data changes another key: it must not write over items.
  const b = todo();
  const pb = persist(b, "app", { storage: disk, debounce: 0 });
  assert.equal(b.items[0].done, true, "loaded");
  disk.m.set("app:items", JSON.stringify([{ id: 9, text: "from tab a", done: false }]));
  b.title = "from tab b";
  assert.equal(JSON.parse(disk.m.get("app:items")!)[0].id, 9, "tab b did not save a key it did not change");
  pa.stop(); pb.stop();

  // Broken entry: loud, and never written over.
  disk.m.set("app:prefs", "{not json");
  const c = todo();
  assert.throws(() => persist(c, "app", { storage: disk }), /could not read "app:prefs"/);
  const errors: string[] = [];
  const pc = persist(c, "app", { storage: disk, debounce: 0, onError: (e, k) => errors.push(k + ": " + e.message) });
  assert.deepEqual(pc.blocked, ["prefs"]);
  c.prefs.dark = false; c.title = "ok";
  assert.equal(disk.m.get("app:prefs"), "{not json", "the unreadable entry is untouched");
  assert.equal(JSON.parse(disk.m.get("app:title")!), "ok");
  pc.stop();

  // Unknown version without migrate: nothing loaded, nothing saved over.
  const d = todo();
  const errs: Error[] = [];
  const pd = persist(d, "app", { storage: disk, debounce: 0, version: 2, onError: (e) => errs.push(e) });
  assert.match(errs.map(String).join(), /version undefined, this is version 2/);
  d.title = "v2";
  assert.equal(JSON.parse(disk.m.get("app:title")!), "ok");
  pd.stop();

  // A failed write is tried again.
  const disk2 = new FakeStorage();
  const e = todo();
  const failed: string[] = [];
  const pe = persist(e, "x", { storage: disk2, debounce: 0, onError: (_, k) => failed.push(String(k)) });
  disk2.failWrites = true; e.title = "one"; assert.equal(disk2.m.has("x:title"), false);
  disk2.failWrites = false; e.prefs.dark = true;
  assert.equal(JSON.parse(disk2.m.get("x:title")!), "one", "the earlier failed key was saved with the next write");
  pe.stop();
  // 3.x argument order still works.
  const f = todo(); persist(disk2, f, { key: "x" }).stop(); assert.equal(f.title, "one");
}

// ---- two tabs over a real BroadcastChannel, each with undo ----
{
  const A = todo(), B = todo();
  const ca = new BroadcastChannel("jods-moonshot-test"), cb = new BroadcastChannel("jods-moonshot-test");
  const la = sync(A, ca, { peer: "a" }), lb = sync(cb, B, { peer: "b" }); // either argument order
  const ha = undo(A);
  A.items[0].text = "from a";          // same row, different fields
  B.items[0].done = true;
  A.items.push({ id: 2, text: "a2", done: false });
  B.items.unshift({ id: 3, text: "b3", done: false });
  B.prefs.dark = true;
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(json(A), json(B));
  assert.deepEqual(json(A).items.map((x: any) => x.id), [3, 1, 2]);
  assert.deepEqual(json(A).items[1], { id: 1, text: "from a", done: true }, "both edits to one row survive");
  // Undo in tab A takes back A's own writes only.
  ha.back(); ha.back();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(json(A), json(B));
  assert.deepEqual(json(B).items, [{ id: 3, text: "b3", done: false }, { id: 1, text: "a", done: true }]);
  assert.equal(B.prefs.dark, true);
  la.stop(); lb.stop(); ca.close(); cb.close();
}

// ---- wrong calls say what to do ----
{
  const s: any = store({ n: 1, total: computed((s: any) => s.n * 2), list: [1, 2] });
  const says = (fn: () => unknown, re: RegExp) => assert.throws(fn, re);
  says(() => store([1, 2] as any), /Wrap the array: store\(\{ items/);
  says(() => store("x" as any), /needs an object, got string/);
  says(() => store(new Map() as any), /plain object, got Map/);
  says(() => { s.m = new Map(); }, /Map values are not tracked\. Use a plain object/);
  says(() => { s.total = 3; }, /"total" is computed/);
  says(() => { s.list[5] = 1; }, /cannot have holes/);
  says(() => { delete s.list[0]; }, /Use list\.splice\(0, 1\)/);
  says(() => { s.list.foo = 1; }, /Arrays hold items only/);
  says(() => { s.inner = s; }, /A store cannot be put inside a store/);
  says(() => (onUpdate as any)(() => {}, s), /arguments are swapped/);
  says(() => (batch as any)(async () => {}), /must not be async/);
  says(() => (sync as any)(s, {}), /needs postMessage\(\) or send\(\)/);
  says(() => (sync as any)({}, {}), /one argument must be a store/);
  says(() => (persist as any)(s), /give the storage key as a string/);
  says(() => (undo as any)({}), /must be a store/);
  s.bad = computed(() => { s.n = 5; return 1; });
  says(() => s.bad, /computed\(\) must not write/);
  s.loop = computed((s: any) => s.loop);
  says(() => s.loop, /reads itself/);
  const stop = effect(() => { s.n = s.n + 1; });
  says(() => { s.n = 0; }, /keeps writing what wakes it/);
  stop();
}
console.log("features ok");
process.exit(0);
