// JS reproductions, against the real build, of every counterexample TLC
// finds in formal/protocols (the rows of run.mjs marked bug or limit).
// Each one follows the TLC trace step by step with fake timers and a fake
// transport, and checks the same property the model checks.
//
// A reproduction "holds" while the build still shows the problem.  The
// script exits 1 when one stops reproducing: the code changed, so the row
// in run.mjs and the constant in the model have to change with it.
// A reproduction with fixedBy expects NOT REPRODUCED instead, and the script
// exits 1 if that problem reproduces again or the reproduction throws.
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

// ---- fake timers ----------------------------------------------------------
let timers = [], timerId = 0, owner = null;
globalThis.window = globalThis; // a page, not a server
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
const repro = (id, title, fn, fixedBy) => (REPROS[id] = { title, fn, fixedBy });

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

// ---- jods/persist (retired on 7.0) ----------------------------------------
// persist-4, persist-6, persist-7 and persist-8 tested jods/persist and
// jods/persist/local, which were removed in 7.0. They still run on main for 6.x.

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
let gone = 0, unexpected = 0;
for (const [id, { title, fn, fixedBy }] of Object.entries(REPROS)) {
  if (only && !id.includes(only)) continue;
  let r;
  try { r = await fn(); } catch (e) { r = { broken: false, threw: true, detail: `threw ${e.message}` }; }
  if (!r.broken) gone++;
  const ok = fixedBy ? !r.broken && !r.threw && r.retained !== false : r.broken;
  if (!ok) unexpected++;
  console.log(`${r.broken ? "reproduces" : "NOT REPRODUCED"}  ${id.padEnd(10)} ${title}\n            ${r.detail}`);
  if (fixedBy) console.log(`            ${ok ? "expected" : "UNEXPECTED"}: fixed by ${fixedBy}, expects NOT REPRODUCED with both saves retained`);
}
console.log(`repro: ${gone} of ${Object.keys(REPROS).length} no longer reproduce, ${unexpected} unexpected`);
process.exit(unexpected ? 1 : 0);
