// JS reproductions, against the real build, of every counterexample TLC
// finds in formal/protocols (the rows of run.mjs marked bug or limit).
// Each one follows the TLC trace step by step with fake timers and a fake
// transport, and checks the same property the model checks.
//
// A reproduction "holds" while the build still shows the problem.  The
// script exits 1 when one stops reproducing: the code changed, so the row
// in run.mjs and the constant in the model have to change with it.
//
// JODS_DIST=/path/to/dist selects the build (default <repo>/dist).
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const load = (f) => import(pathToFileURL(path.join(DIST, f)).href);
const { store, json } = await load("index.js");
const { sync } = await load("sync.js");
const { persist, clearPersisted } = await load("persist.js");
const { persist: persistLocal } = await load("persist-local.js");

// ---- fake timers ----------------------------------------------------------
let timers = [], timerId = 0, owner = null;
globalThis.setTimeout = (fn, ms) => { timers.push({ id: ++timerId, fn, ms, owner }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (who, fn) => { const prev = owner; owner = who; try { return fn(); } finally { owner = prev; } };
// Fires the pending timer of `who` with this delay
function fire(who, ms) {
  const i = timers.findIndex((t) => t.owner === who && t.ms === ms);
  if (i < 0) throw new Error(`no ${ms} ms timer for ${who}`);
  const [t] = timers.splice(i, 1);
  as(who, t.fn);
}
const tick = () => new Promise((r) => setImmediate(r));

// ---- fake transport: every peer hears every other peer --------------------
function network() {
  const peers = {}, wire = [];
  return {
    wire,
    join(name, state, options) {
      const socket = { readyState: 1, onmessage: null, onopen: null, onclose: null,
        send(m) { if (socket.readyState === 1) for (const [n, p] of Object.entries(peers)) if (n !== name && p.socket.readyState === 1) wire.push({ from: name, to: n, m }); } };
      const s = store(state);
      peers[name] = { s, socket };
      as(name, () => sync(socket, s, options));
      return s;
    },
    // Hands message number i (from 0) to its receiver
    deliver(i = 0) { const [{ to, m }] = wire.splice(i, 1); as(to, () => peers[to].socket.onmessage({ data: m })); },
    deliverAll() { while (wire.length) this.deliver(); },
    close(name) { peers[name].socket.readyState = 3; for (let i = wire.length - 1; i >= 0; i--) if (wire[i].to === name) wire.splice(i, 1); as(name, () => peers[name].socket.onclose?.()); },
    open(name) { peers[name].socket.readyState = 1; as(name, () => peers[name].socket.onopen?.()); },
    quiet: (ms = [100, 300]) => !wire.length && !timers.some((t) => ms.includes(t.ms)),
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const REPROS = {};
const repro = (id, title, fn) => (REPROS[id] = { title, fn });

// ---- jods/sync ------------------------------------------------------------
repro("sync-5", "two peers writing the same key swap values", () => {
  const net = network();
  const A = net.join("A", { x: 0 }, { throttle: 0 }), B = net.join("B", { x: 0 }, { throttle: 0 });
  as("B", () => { B.x = 1; });
  as("A", () => { A.x = 2; });
  net.deliverAll();
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("sync-6", "two diffs delivered out of order leave the older value", () => {
  const net = network();
  const A = net.join("A", { x: 0 }, { throttle: 0 }), B = net.join("B", { x: 0 }, { throttle: 0 });
  as("A", () => { A.x = 1; });
  as("A", () => { A.x = 2; });
  net.deliver(1); net.deliver(0);
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("sync-8", "a peer that was disconnected never gets what it missed", () => {
  const net = network();
  const A = net.join("A", { x: 0 }, { throttle: 0 }), B = net.join("B", { x: 0 }, { throttle: 0 });
  net.close("B");
  as("A", () => { A.x = 1; });
  net.open("B");
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("list-2", "two concurrent pushes each overwrite the other", () => {
  const net = network();
  const A = net.join("A", { l: [1, 2] }, { throttle: 0 }), B = net.join("B", { l: [1, 2] }, { throttle: 0 });
  as("A", () => { A.l.push(3); });
  as("B", () => { B.l.push(4); });
  net.deliverAll();
  return { broken: !same(json(A), json(B)) && A.l.length === 3, detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});

// ---- jods/persist ---------------------------------------------------------
function storage({ initial = null, async = false } = {}) {
  const st = { disk: initial, flight: [], reads: [] };
  st.api = {
    getItem: () => { if (!async) return st.disk; const seen = st.disk; return new Promise((r) => st.reads.push(() => r(seen))); },
    setItem: (_k, v) => { if (!async) { st.disk = v; return; } return new Promise((r) => st.flight.push(() => { st.disk = v; r(); })); },
    removeItem: () => { st.disk = null; },
  };
  return st;
}
repro("persist-4", "a write inside the debounce window is lost when the tab goes away", () => {
  timers = [];
  const st = storage({ initial: '{"a":9}' });
  const s = store({ a: 0 });
  as("T1", () => persist(st.api, s, { key: "k" }));
  fire("T1", 100);
  as("T1", () => { s.a = 1; });
  const flushed = st.disk === JSON.stringify(json(s));
  timers = [];                           // the page is gone; nothing flushed on pagehide
  return { broken: !flushed, detail: `store ${JSON.stringify(json(s))}  storage ${st.disk}` };
});
repro("persist-6", "two tabs writing different keys: the last save wins for every key", () => {
  timers = [];
  const st = storage({ initial: '{"a":9,"b":9}' });
  const one = store({ a: 0, b: 0 }), two = store({ a: 0, b: 0 });
  as("T1", () => persist(st.api, one, { key: "k" }));
  as("T2", () => persist(st.api, two, { key: "k" }));
  fire("T1", 100); fire("T2", 100);
  as("T1", () => { one.a = 1; });
  fire("T1", 100);
  as("T2", () => { two.b = 2; });
  fire("T2", 100);
  return { broken: !timers.length && JSON.parse(st.disk).a !== 1, detail: `storage ${st.disk}; tab 1 saved a: 1` };
});

repro("persist-7", "persist/local: another tab saves between the read and the write of a save", () => {
  timers = [];
  let disk = '{"a":9,"b":9}', between = null;
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    // `between` runs after this tab has read, before it writes
    getItem: () => { const seen = disk, run = between; between = null; run?.(); return seen; },
    setItem: (_k, v) => { disk = v; },
  } });
  const one = store({ a: 0, b: 0 }), two = store({ a: 0, b: 0 });
  as("T1", () => persistLocal(one, "k"));
  as("T2", () => persistLocal(two, "k"));
  as("T1", () => { one.a = 1; });
  as("T2", () => { two.b = 2; });
  between = () => fire("T2", 100);
  fire("T1", 100);
  delete globalThis.localStorage;
  return { broken: !timers.length && disk === '{"a":1,"b":9}', detail: `storage ${disk}; tab 2 saved b: 2` };
});

repro("persist-8", "persist/local: an old and a new version keep saving, only the first backup is kept", () => {
  timers = [];
  const disk = { k: '{"old":[],"version":1}' };
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => disk[k] ?? null, setItem: (k, v) => { disk[k] = v; } } });
  const v2 = () => { const s = store({ new: [] }); return { s, stop: persistLocal(s, "k", { version: 2, migrate: (d) => ({ new: d.old }), debounceMs: 0 }) }; };
  const old = store({ old: [] });
  persistLocal(old, "k", { version: 1, debounceMs: 0 });
  for (const n of [1, 2]) {
    const tab = v2();
    tab.s.new.push(`new ${n}`);
    tab.stop();
    old.old.push(`old ${n}`);
  }
  delete globalThis.localStorage;
  const all = JSON.stringify(disk);
  return { broken: all.includes("new 1") && !all.includes("new 2"), detail: all };
});

// ---- persist/local and sync on one store ----------------------------------
// Two tabs. Only T1 writes. The order of the steps is TLC's.
function tabsWithSync() {
  timers = [];
  let disk = null;
  const hear = {}, net = network(), stores = {};
  globalThis.addEventListener = (type, fn) => { if (type === "storage") hear[owner] = fn; };
  globalThis.removeEventListener = () => {};
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => (k === "k" ? disk : null), setItem: (_k, v) => { disk = v; } } });
  for (const t of ["T1", "T2"]) { stores[t] = net.join(t, { x: 0 }, { throttle: 100 }); as(t, () => persistLocal(stores[t], "k", { debounceMs: 70 })); fire(t, 100); }
  return {
    write: (t, v) => as(t, () => { stores[t].x = v; }),
    save: (t) => fire(t, 70),
    take(t) { as(t, () => hear[t]({ key: "k" })); },
    send: (t) => fire(t, 100),
    deliver: (t) => net.deliver(net.wire.findIndex((m) => m.to === t)),
    values: () => `${stores.T1.x},${stores.T2.x},${JSON.parse(disk).x}`,
    quiet: () => !timers.length && !net.wire.length,
    end() { delete globalThis.localStorage; },
  };
}
repro("both-1", "persist/local and sync in two tabs: an older value replaces the last write", () => {
  const w = tabsWithSync();
  w.write("T1", 1); w.save("T1"); w.take("T2"); w.write("T1", 2); w.send("T2"); w.deliver("T1");
  w.save("T1"); w.send("T1");
  const quiet = w.quiet(), detail = w.values();
  w.end();
  return { broken: quiet && detail === "1,1,1", detail: `T1 wrote 1, then 2. Now T1, T2, storage: ${detail}` };
});
repro("both-2", "persist/local and sync in two tabs: two values go around without end", () => {
  const w = tabsWithSync();
  w.write("T1", 1); w.save("T1"); w.take("T2"); w.write("T1", 2); w.send("T2"); w.save("T1"); w.deliver("T1"); w.send("T1");
  const seen = [];
  for (let i = 0; i < 6; i++) { w.take("T2"); w.send("T2"); w.save("T1"); w.deliver("T1"); seen.push(w.values()); }
  w.end();
  return { broken: seen[0] !== seen[1] && seen.every((v, i) => v === seen[i % 2]), detail: `nobody writes any more. T1, T2, storage: ${seen.join("  ")}` };
});

// ---- the design LazyCore.tla specifies, shown on @preact/signals-core -----
repro("core-1", "an effect re-runs with the value it already saw after a computed is read inside a batch", () => {
  const p = createRequire(import.meta.url)("@preact/signals-core");
  const a = p.signal(0), twice = p.computed(() => a.value * 2), seen = [];
  p.effect(() => { seen.push(twice.value); });
  p.batch(() => { a.value = 1; twice.peek(); a.value = 0; });
  return { broken: seen.length === 2 && seen[0] === seen[1], detail: `effect saw ${JSON.stringify(seen)}` };
});

const only = process.argv[2];
if (only && !Object.keys(REPROS).some((id) => id.includes(only))) throw new Error(`no reproduction matches "${only}"`);
let gone = 0;
for (const [id, { title, fn }] of Object.entries(REPROS)) {
  if (only && !id.includes(only)) continue;
  let r;
  try { r = await fn(); } catch (e) { r = { broken: false, detail: `threw ${e.message}` }; }
  if (!r.broken) gone++;
  console.log(`${r.broken ? "reproduces" : "NOT REPRODUCED"}  ${id.padEnd(10)} ${title}\n            ${r.detail}`);
}
console.log(`repro: ${gone} of ${Object.keys(REPROS).length} no longer reproduce`);
process.exit(gone ? 1 : 0);
