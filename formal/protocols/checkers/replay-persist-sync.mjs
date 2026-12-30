// Model-to-code conformance for persist and sync on one store (see replay-sync.mjs).
// Drives the REAL persist() of jods/persist/local (or jods/persist) and the
// REAL sync() on the same stores through every transition of PersistSync.tla.
// Compares every store, the storage, the timers, the "storage" events and the
// messages on their way.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { conformance } from "./graph.mjs";
import { today, wrong } from "./today.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const load = (f) => import(pathToFileURL(path.join(DIST, f)).href);
const { store } = await load("index.js");
const { sync } = await load("sync.js");
const { persist } = await load("persist.js");
const { persist: persistLocal } = await load("persist-local.js");

const SAVE_MS = 70, SEND_MS = 100; // different, to tell the two timers apart
let timers = [], timerId = 0, current = null;
globalThis.window = globalThis; // a page, not a server
globalThis.setTimeout = (fn, ms) => { timers.push({ id: ++timerId, fn, ms, peer: current }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (peer, fn) => { const prev = current; current = peer; try { return fn(); } finally { current = prev; } };
function fire(peer, ms) {
  const i = timers.findIndex((t) => t.peer === peer && t.ms === ms);
  if (i < 0) throw new Error(`no ${ms} ms timer pending for ${peer}`);
  as(peer, timers.splice(i, 1)[0].fn);
}

function world(c) {
  timers = [];
  let disk = null;
  const peers = {};
  globalThis.addEventListener = (type, fn) => { if (type === "storage") peers[current].hear = fn; };
  globalThis.removeEventListener = () => {};
  const storage = {
    getItem: (k) => (k === "k" ? disk : null),
    setItem: (_k, v) => {
      if (v !== disk) for (const p of c.Tabs) if (p !== current && peers[p].hear) peers[p].told = true;
      disk = v;
    },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  for (const p of c.Peers) {
    const peer = (peers[p] = { s: store({ x: 0 }), net: [], told: false });
    peer.socket = { readyState: 1, onmessage: null, send(m) { for (const q of c.Peers) if (q !== p) peers[q].net.push(m); } };
  }
  for (const p of c.Peers) as(p, () => {
    if (c.Tabs.includes(p)) c.Takes ? persistLocal(peers[p].s, "k", { debounceMs: SAVE_MS }) : persist(storage, peers[p].s, { key: "k", debounceMs: SAVE_MS });
    sync(peers[p].socket, peers[p].s, { throttle: SEND_MS });
  });
  return {
    step([kind, p, v]) {
      const peer = peers[p];
      if (kind === "Write") as(p, () => { peer.s.x = v; });
      else if (kind === "Take") as(p, () => { peer.told = false; peer.hear({ key: "k", type: "storage" }); });
      else if (kind === "Save") fire(p, SAVE_MS);
      else if (kind === "Send") fire(p, SEND_MS);
      else if (kind === "Deliver") as(p, () => peer.socket.onmessage({ data: peer.net.shift() }));
      else throw new Error("unknown action " + kind);
    },
    view() {
      const each = (fn) => Object.fromEntries(c.Peers.map((p) => [p, fn(peers[p], p)]));
      const timer = (ms) => each((_, p) => timers.some((t) => t.peer === p && t.ms === ms));
      return { disk: disk === null ? 99 : JSON.parse(disk).x, store: each((p) => p.s.x), told: each((p) => p.told), saveT: timer(SAVE_MS), sendT: timer(SEND_MS),
        net: each((p) => p.net.map((m) => JSON.parse(m).changes.x.__new)) };
    },
  };
}
const modelView = ({ disk, store, told, saveT, sendT, net }) => ({ disk, store, told, saveT, sendT, net });

const base = { Peers: ["T1", "T2"], Tabs: ["T1", "T2"], Writers: ["T1", "T2"], MaxWrites: 2, MaxSends: 4, Takes: true, ...today("PersistSync") };
await conformance("replay-persist-sync", {
  module: "PersistSync", makeWorld: world, modelView,
  configs: [
    ["local, 2 tabs", base],
    ["local, tabs+device", { ...base, Peers: ["T1", "T2", "D"], Writers: ["D"], MaxWrites: 1 }],
    ["persist, 2 tabs", { ...base, Takes: false }],
  ],
  // SendTaken only matters when takes happen; with TakeFromTabs false it is inert.
  wrong: [wrong("PersistSync", "TakeFromTabs", base)],
});
