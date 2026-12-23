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
repro("sync-1", "a local write is dropped when a remote patch lands inside the throttle window", () => {
  const net = network();
  const A = net.join("A", { x: 0, y: 0 }), B = net.join("B", { x: 0, y: 0 });   // default options: throttle 100 ms
  fire("A", 100); fire("B", 100);        // the timers armed by sync() itself
  as("A", () => { A.x = 1; });           // A's throttle timer is armed
  as("B", () => { B.y = 2; });           // B's throttle timer is armed
  fire("B", 100);                        // B sends { y: 2 }
  net.deliver();                         // A applies it and resets its baseline to the whole store
  fire("A", 100);                        // A diffs against that baseline: nothing to send
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}  (x: 1 never reaches B)` };
});
repro("sync-2", "batchUpdates drops a sibling key of a nested object", () => {
  const net = network();
  const A = net.join("A", { u: { a: 0, b: 0 } }, { throttle: 0, batchUpdates: true });
  const B = net.join("B", { u: { a: 0, b: 0 } }, { throttle: 0, batchUpdates: true });
  as("A", () => { A.u.a = 1; });         // pending { u: { a } }
  as("A", () => { A.u.b = 2; });         // Object.assign replaces it with { u: { b } }
  fire("A", 300);
  net.deliverAll();
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("sync-3", "a write made while the socket is closed is not sent when it reopens", () => {
  const net = network();
  const A = net.join("A", { x: 0 }), B = net.join("B", { x: 0 });
  fire("A", 100); fire("B", 100);
  as("A", () => { A.x = 1; });
  net.close("A");
  fire("A", 100);                        // socket not open: nothing sent
  net.open("A");                         // only the status changes
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}  (nothing pending)` };
});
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
repro("sync-7", "a batched change is lost for good when the socket closes during the batch window", () => {
  const net = network();
  const A = net.join("A", { x: 0, y: 0 }, { throttle: 0, batchUpdates: true });
  const B = net.join("B", { x: 0, y: 0 }, { throttle: 0, batchUpdates: true });
  as("A", () => { A.x = 1; });           // in the pending batch; the baseline already includes it
  net.close("A");
  fire("A", 300);                        // the batch is sent into a closed socket
  net.open("A");
  as("A", () => { A.y = 2; });           // a later write only sends { y }
  fire("A", 300);
  net.deliverAll();
  return { broken: net.quiet() && json(B).x !== 1 && json(B).y === 2, detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("sync-8", "a peer that was disconnected never gets what it missed", () => {
  const net = network();
  const A = net.join("A", { x: 0 }, { throttle: 0 }), B = net.join("B", { x: 0 }, { throttle: 0 });
  net.close("B");
  as("A", () => { A.x = 1; });
  net.open("B");
  return { broken: net.quiet() && !same(json(A), json(B)), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
});
repro("list-1", "a remove and a push from two peers leave a hole in both lists", () => {
  const net = network();
  const A = net.join("A", { l: [1, 2] }, { throttle: 0 }), B = net.join("B", { l: [1, 2] }, { throttle: 0 });
  as("A", () => { A.l.push(3); });
  as("B", () => { B.l.splice(0, 1); });
  net.deliverAll();
  const holes = (l) => Array.from({ length: l.length }, (_, i) => i in l).includes(false);
  return { broken: holes(A.l) || holes(B.l), detail: `A ${JSON.stringify(json(A))}  B ${JSON.stringify(json(B))}` };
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
repro("persist-1", "async hydration overwrites a write made while loading", async () => {
  timers = [];
  const st = storage({ initial: '{"a":9,"b":9}', async: true });
  const s = store({ a: 0, b: 0 });
  const ready = as("T1", () => persist(st.api, s, { key: "k" }));
  s.a = 2;                               // the user acts before the read resolves
  st.reads.forEach((r) => r());
  await ready;
  return { broken: json(s).a !== 2, detail: `store ${JSON.stringify(json(s))} after hydration; the user wrote a: 2` };
});
repro("persist-2", "two async saves that land out of order leave the older snapshot", async () => {
  timers = [];
  const st = storage({ async: true });
  const s = store({ a: 0 });
  const ready = as("T1", () => persist(st.api, s, { key: "k" }));
  owner = "T1";
  st.reads.forEach((r) => r());
  await ready;                           // hydration done; the first save is scheduled
  owner = null;
  fire("T1", 100);                       // save 1: { a: 0 }
  as("T1", () => { s.a = 1; });
  fire("T1", 100);                       // save 2: { a: 1 }
  st.flight[1](); st.flight[0]();        // the storage finishes them in the other order
  await tick();
  return { broken: !timers.length && st.disk !== JSON.stringify(json(s)), detail: `store ${JSON.stringify(json(s))}  storage ${st.disk}` };
});
repro("persist-3", "stop() leaves the debounce timer armed: it writes after clearPersisted()", () => {
  timers = [];
  const st = storage({ initial: '{"a":9}' });
  const s = store({ a: 0 });
  const stop = as("T1", () => persist(st.api, s, { key: "k" }));
  stop();
  clearPersisted(st.api, "k");
  const pending = timers.length;
  fire("T1", 100);
  return { broken: pending === 1 && st.disk !== null, detail: `storage after stop() and clearPersisted(): ${st.disk}` };
});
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
repro("persist-5", "opening a second tab rolls back what the first tab saved", () => {
  timers = [];
  const st = storage({ initial: '{"a":9}' });
  const one = store({ a: 0 }), two = store({ a: 0 });
  as("T1", () => persist(st.api, one, { key: "k" }));
  fire("T1", 100);
  as("T1", () => { one.a = 1; });        // T1's save is due in 100 ms
  as("T2", () => persist(st.api, two, { key: "k" }));   // T2 loads a: 9 and schedules a save of it, due later
  fire("T1", 100);                       // storage: a = 1
  fire("T2", 100);                       // storage: a = 9 again; T2 never wrote anything
  return { broken: !timers.length && st.disk !== JSON.stringify(json(one)), detail: `tab 1 ${JSON.stringify(json(one))}  storage ${st.disk}` };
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

// ---- the design LazyCore.tla specifies, shown on @preact/signals-core -----
repro("core-1", "an effect re-runs with the value it already saw after a computed is read inside a batch", () => {
  const p = createRequire(import.meta.url)("@preact/signals-core");
  const a = p.signal(0), twice = p.computed(() => a.value * 2), seen = [];
  p.effect(() => { seen.push(twice.value); });
  p.batch(() => { a.value = 1; twice.peek(); a.value = 0; });
  return { broken: seen.length === 2 && seen[0] === seen[1], detail: `effect saw ${JSON.stringify(seen)}` };
});

const only = process.argv[2];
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
