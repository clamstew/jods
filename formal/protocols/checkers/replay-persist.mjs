// Model-to-code conformance for jods/persist and jods/persist/local (see replay-sync.mjs).
// Drives the REAL persist() with a fake storage and fake timers through
// every transition of PersistTabs.tla and compares, after each step: the
// stored snapshot, every tab's store, which debounce timers are armed and
// in which order, and the async writes still in flight. For persist/local
// also: which tabs have a "storage" event on its way.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { conformance } from "./graph.mjs";
import { today, wrong } from "./today.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store, json } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { persist, clearPersisted } = await import(pathToFileURL(path.join(DIST, "persist.js")).href);

const { persist: persistLocal } = await import(pathToFileURL(path.join(DIST, "persist-local.js")).href);

const realSetImmediate = setImmediate;
const settle = () => new Promise((r) => realSetImmediate(r)); // let promise chains run
let timers = [], timerId = 0, current = null;
// Only debounce timers matter here. The 30 s limit on a stuck save never fires in the model.
globalThis.window = globalThis; // a page, not a server
globalThis.setTimeout = (fn, ms) => { if (ms >= 10_000) return ++timerId; timers.push({ id: ++timerId, fn, ms, tab: current }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (tab, fn) => { const prev = current; current = tab; try { return fn(); } finally { current = prev; } };

// Text that is not JSON is compared as it is, so it shows up as a difference
const parsed = (text) => { try { return JSON.parse(text); } catch { return `not JSON: ${text}`; } };

function world(c) {
  timers = [];
  let disk = c.OldData ? JSON.stringify(Object.fromEntries(c.Keys.map((k) => [k, c.OldValue]))) : null;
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
        disk: parsed(disk),
        store: Object.fromEntries(c.Tabs.map((t) => [t, json(tabs[t].s)])),
        timer: rank,
        flight: flight.map((f) => parsed(f.value)),
      };
    },
  };
}

// jods/persist/local: every tab uses the same localStorage, and the tests play the
// browser, which tells the other tabs that listen when the stored text changed.
function localWorld(c) {
  timers = [];
  let disk = c.OldData ? JSON.stringify(Object.fromEntries(c.Keys.map((k) => [k, c.OldValue]))) : null;
  const tabs = {};
  globalThis.addEventListener = (type, fn) => { if (type === "storage") tabs[current].hear = fn; };
  globalThis.removeEventListener = (type, fn) => { if (tabs[current].hear === fn && type === "storage") { tabs[current].hear = null; tabs[current].told = false; } };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k) => (k === "k" ? disk : null),
    setItem: (_k, v) => {
      if (v !== disk) for (const t of c.Tabs) if (t !== current && tabs[t].hear) tabs[t].told = true;
      disk = v;
    },
  } });
  c.Tabs.forEach((t, i) => {
    const s = store(Object.fromEntries(c.Keys.map((k) => [k, 0])));
    tabs[t] = { s, stop: null, hear: null, told: false };
    // The subscriber of Stamp: on every change it writes this tab's own value
    if (c.Stamp.length) s.subscribe(() => { for (const k of c.Stamp) s[k] = 11 + i; }, { skipInitialCall: true });
  });
  return {
    step([kind, t, k, v]) {
      const tab = tabs[t];
      as(t, () => {
        if (kind === "Start") tab.stop = persistLocal(tab.s, "k");
        else if (kind === "Write") { if (v === GONE) delete tab.s[k]; else tab.s[k] = v; }
        else if (kind === "Take") { tab.told = false; tab.hear({ key: "k", type: "storage" }); }
        else if (kind === "TimerFire") {
          const i = timers.findIndex((x) => x.tab === t);
          if (i < 0) throw new Error(`no timer armed for ${t}`);
          timers.splice(i, 1)[0].fn();
        } else if (kind === "Stop") tab.stop();
        else throw new Error("unknown action " + kind);
      });
    },
    view: () => ({
      disk: parsed(disk),
      store: Object.fromEntries(c.Tabs.map((t) => [t, json(tabs[t].s)])),
      timer: Object.fromEntries(c.Tabs.map((t) => [t, timers.findIndex((x) => x.tab === t) + 1])),
      told: Object.fromEntries(c.Tabs.map((t) => [t, tabs[t].told])),
    }),
  };
}
const GONE = 98; // a deleted key in the model
const none = (v) => (Array.isArray(v) && v.length === 0 ? null : v);
const present = (o) => o && Object.fromEntries(Object.entries(o).filter(([, v]) => v !== GONE));
const modelView = (st, c) => ({
  disk: present(none(st.disk)), store: Object.fromEntries(Object.entries(st.store).map(([t, s]) => [t, present(s)])), timer: st.timer,
  ...(c.PerKeyMerge
    ? { told: Object.fromEntries(Object.entries(st.told).map(([t, told]) => [t, told && st.phase[t] === "on"])) }
    : { flight: st.flight.map((f) => f.v) }),
});

const base = { Tabs: ["T1"], Keys: ["a", "b"], OldData: true, OldValue: 9, Async: false, InOrder: false, MaxWrites: 3, CanUnload: false, CanClear: true, WritersOf: "any", SameDebounce: true,
  PerKeyMerge: false, Locked: true, Stamp: [], Deletes: [], ...today("PersistTabs") };
const local = { Tabs: ["T1", "T2"], PerKeyMerge: true };
const flip = (rule, constants) => wrong("PersistTabs", rule, { ...base, ...constants });
await conformance("replay-persist", {
  module: "PersistTabs", makeWorld: (c) => (c.PerKeyMerge ? localWorld : world)(c), modelView,
  configs: [
    ["sync",            base],
    ["sync, empty key", { ...base, OldData: false }],
    ["async",           { ...base, Async: true }],
    ["2 tabs",          { ...base, Tabs: ["T1", "T2"], MaxWrites: 2 }],
    ["2 tabs, async",   { ...base, Tabs: ["T1", "T2"], Keys: ["a"], Async: true, InOrder: true, MaxWrites: 2, CanClear: false }],
    ["local",           { ...base, ...local }],
    ["local, empty key", { ...base, ...local, OldData: false, MaxWrites: 2 }],
    ["local, subscriber", { ...base, ...local, Stamp: ["b"] }],
    ["local, delete",    { ...base, ...local, OldValue: 0, Deletes: ["b"], MaxWrites: 2 }],
    ["local, delete, empty", { ...base, ...local, OldData: false, Deletes: ["b"], MaxWrites: 2 }],
  ],
  wrong: [ // CancelOnStop is not here: it says nothing while FlushOnStop is on
    flip("LoadMerges", { Async: true }),
    flip("SaveOnSubscribe"),
    flip("SkipUnchanged", { OldData: false }),
    flip("FlushOnStop"),
    flip("OneAtATime", { Async: true }),
    flip("KeepUnsaved", local),
    flip("AbsorbAnswers", { ...local, OldData: false, Stamp: ["b"] }),
    flip("NotesEqual", { ...local, OldValue: 0, Deletes: ["b"] }),
  ],
});
