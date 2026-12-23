// Model-to-code conformance for jods/persist (see replay-sync.mjs).
// Drives the REAL persist() with a fake storage and fake timers through
// every transition of PersistTabs.tla and compares, after each step: the
// stored snapshot, every tab's store, which debounce timers are armed and
// in which order, and the async writes still in flight.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { conformance } from "./graph.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store, json } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { persist, clearPersisted } = await import(pathToFileURL(path.join(DIST, "persist.js")).href);

const realSetImmediate = setImmediate;
const settle = () => new Promise((r) => realSetImmediate(r)); // let promise chains run
let timers = [], timerId = 0, current = null;
// Only debounce timers matter here. The 30 s limit on a stuck save never fires in the model.
globalThis.setTimeout = (fn, ms) => { if (ms >= 10_000) return ++timerId; timers.push({ id: ++timerId, fn, ms, tab: current }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (tab, fn) => { const prev = current; current = tab; try { return fn(); } finally { current = prev; } };

function world(c) {
  timers = [];
  let disk = c.OldData ? JSON.stringify(Object.fromEntries(c.Keys.map((k) => [k, 9]))) : null;
  const flight = []; // async setItem calls: { value, done }
  const reads = {};  // tab -> resolvers of its pending getItem promises
  const tabs = {};
  for (const t of c.Tabs) tabs[t] = { s: store(Object.fromEntries(c.Keys.map((k) => [k, 0]))), stop: null };
  const storageFor = (t) => ({
    getItem: () => {
      if (!c.Async) return disk;
      const seen = disk; // the read sees storage as it is now
      return new Promise((r) => (reads[t] ??= []).push(() => r(seen)));
    },
    setItem: (_k, v) => {
      if (!c.Async) { disk = v; return; }
      return new Promise((r) => flight.push({ value: v, done: r }));
    },
    removeItem: () => { disk = null; },
  });
  return {
    async step([kind, a, b, v]) {
      if (kind === "Start") {
        const r = as(a, () => persist(storageFor(a), tabs[a].s, { key: "k" }));
        if (r instanceof Promise) r.then((stop) => (tabs[a].stop = stop)); else tabs[a].stop = r;
      } else if (kind === "LoadDone") { current = a; for (const r of reads[a].splice(0)) r(); await settle(); current = null; }
      else if (kind === "Write") as(a, () => { tabs[a].s[b] = v; });
      else if (kind === "TimerFire") {
        const i = timers.findIndex((t) => t.tab === a);
        if (i < 0) throw new Error(`no timer armed for ${a}`);
        const [t] = timers.splice(i, 1);
        as(a, t.fn);
      } else if (kind === "Land") { const [op] = flight.splice(a - 1, 1); disk = op.value; op.done(); await settle(); }
      else if (kind === "Stop") as(a, () => tabs[a].stop());
      else if (kind === "Clear") clearPersisted(storageFor("user"), "k");
      else if (kind === "Unload") timers = timers.filter((t) => t.tab !== a);
      else throw new Error("unknown action " + kind);
      await settle();
    },
    view() {
      const rank = {};
      for (const t of c.Tabs) rank[t] = 0;
      timers.forEach((t, i) => (rank[t.tab] = i + 1)); // timers[] is in arming order
      return {
        disk: disk === null ? null : JSON.parse(disk),
        store: Object.fromEntries(c.Tabs.map((t) => [t, json(tabs[t].s)])),
        timer: rank,
        flight: flight.map((f) => JSON.parse(f.value)),
      };
    },
  };
}
const none = (v) => (Array.isArray(v) && v.length === 0 ? null : v);
const modelView = (st) => ({ disk: none(st.disk), store: st.store, timer: st.timer, flight: st.flight.map((f) => f.v) });

// The constants that describe the code as it is today.
const TODAY = { CancelOnStop: false, LoadMerges: false, SaveOnSubscribe: true, SkipUnchanged: false, FlushOnStop: false, OneAtATime: false, ...JSON.parse(process.env.JODS_MODEL || "{}") };
// JODS_MODEL='{"Rule":false}' overrides rules, to check a fix against the repaired model before flipping TODAY.
const base = { Tabs: ["T1"], Keys: ["a", "b"], OldData: true, Async: false, InOrder: false, MaxWrites: 3, CanUnload: false, CanClear: true, WritersOf: "any", SameDebounce: true, ...TODAY };
await conformance("replay-persist", {
  module: "PersistTabs", makeWorld: world, modelView,
  configs: [
    ["sync",            base],
    ["sync, empty key", { ...base, OldData: false }],
    ["async",           { ...base, Async: true }],
    ["2 tabs",          { ...base, Tabs: ["T1", "T2"], MaxWrites: 2 }],
    ["2 tabs, async",   { ...base, Tabs: ["T1", "T2"], Keys: ["a"], Async: true, InOrder: true, MaxWrites: 2, CanClear: false }],
  ],
  wrong: [
    ["stop() cancels the timer",        { ...base, CancelOnStop: true }],
    ["hydration keeps local writes",    { ...base, Async: true, LoadMerges: true }],
    ["no save on subscribe",            { ...base, SaveOnSubscribe: false }],
  ],
});
