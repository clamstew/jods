// Model-to-code conformance for jods/persist/local with `version` (see
// replay-sync.mjs).  Drives the REAL persist() of an old and a new version of
// an app through every transition of PersistVersions.tla, and compares the
// storage, the backup, both stores and which tabs have something to save.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { conformance } from "./graph.mjs";
import { today, wrong } from "./today.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { persist } = await import(pathToFileURL(path.join(DIST, "persist-local.js")).href);

let timers = [], timerId = 0, current = null;
globalThis.window = globalThis; // a page, not a server
globalThis.setTimeout = (fn) => { timers.push({ id: ++timerId, fn, tab: current }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
globalThis.addEventListener = globalThis.removeEventListener = () => {};
const as = (tab, fn) => { const prev = current; current = tab; try { return fn(); } finally { current = prev; } };

function world() {
  timers = [];
  const disk = { k: '{"old":[],"version":1}' };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => disk[k] ?? null, setItem: (k, v) => { disk[k] = v; } } });
  const tabs = {};
  // Version 2 has the same list under another name
  const open = (t) => as(t, () => {
    const s = store({ [t]: [] });
    tabs[t] = { s, stop: persist(s, "k", t === "old" ? { version: 1 } : { version: 2, migrate: (d) => ({ new: d.old }) }) };
  });
  open("old");
  const set = (list) => ({ set: [...(list ?? [])].sort() });
  const saved = (text) => { const d = text ? JSON.parse(text) : { version: 0 }; return { v: d.version, e: set(d.old ?? d.new) }; };
  return {
    step([kind, t, e]) {
      if (kind === "Open") open("new");
      else if (kind === "Edit") as(t, () => tabs[t].s[t].push(e));
      else if (kind === "Save") { const i = timers.findIndex((x) => x.tab === t); as(t, timers.splice(i, 1)[0].fn); }
      else if (kind === "Close") { as("new", tabs.new.stop); delete tabs.new; }
      else throw new Error("unknown action " + kind);
    },
    view: () => ({ disk: saved(disk.k), backup: saved(disk["k.backup"]),
      store: Object.fromEntries(["old", "new"].map((t) => [t, set(tabs[t]?.s[t])])),
      dirty: Object.fromEntries(["old", "new"].map((t) => [t, timers.some((x) => x.tab === t)])) }),
  };
}
const sorted = (s) => ({ set: [...s.set].sort() });
const modelView = ({ disk, backup, store, dirty }) => ({ disk: { v: disk.v, e: sorted(disk.e) }, backup: { v: backup.v, e: sorted(backup.e) }, store: { old: sorted(store.old), new: sorted(store.new) }, dirty });

const base = { MaxEdits: 4, MaxOpens: 2, ...today("PersistVersions") };
await conformance("replay-versions", {
  module: "PersistVersions", makeWorld: world, modelView,
  configs: [["old and new tab", base]],
  wrong: [wrong("PersistVersions", "BackUpOther", base)],
});
