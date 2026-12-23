// Model-to-code conformance for jods/sync.
//
// TLC enumerates every reachable state of SyncPeers.tla for a few small
// configurations.  This script then drives the REAL sync() (fake sockets,
// fake timers, real stores) through every transition of that graph and
// compares the observable state after each step: stores, pending throttle
// and batch timers, socket state, and the messages in flight.
//
// It fails (exit 1) when the code and the model disagree, in either
// direction: change sync and the model must change with it.
//
//   node replay-sync.mjs                 replay against the build
//   node replay-sync.mjs --self-test     also check that a wrong model IS caught
//
// JODS_DIST=/path/to/dist selects the build (default <repo>/dist).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { stateGraph, edgeCover } from "./graph.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store, json } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { sync } = await import(pathToFileURL(path.join(DIST, "sync.js")).href);

const THROTTLE_MS = 100, BATCH_MS = 300;

// ---- fake timers: every timer is tagged with the peer whose code set it ---
let timers = [], timerId = 0, current = null;
globalThis.setTimeout = (fn, ms) => { timers.push({ id: ++timerId, fn, ms, peer: current }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (peer, fn) => { const prev = current; current = peer; try { return fn(); } finally { current = prev; } };
function fire(peer, ms) {
  const i = timers.findIndex((t) => t.peer === peer && t.ms === ms);
  if (i < 0) throw new Error(`no ${ms} ms timer pending for ${peer}`);
  const [t] = timers.splice(i, 1);
  as(peer, t.fn);
}

function world(c) {
  timers = [];
  const names = [...c.Peers];
  const queue = {}; // "A>B" -> [changes]
  for (const a of names) for (const b of names) if (a !== b) queue[a + ">" + b] = [];
  const peers = {};
  for (const name of names) {
    const init = {};
    for (const p of c.Paths) if (p === "ua" || p === "ub") (init.u ??= {})[p[1]] = 0; else init[p] = 0;
    const s = store(init);
    const socket = {
      readyState: 1, onmessage: null, onopen: null, onclose: null, onerror: null,
      send(payload) {
        if (socket.readyState !== 1) return;
        for (const other of names) if (other !== name && peers[other].socket.readyState === 1) queue[name + ">" + other].push(payload);
      },
    };
    peers[name] = { s, socket };
  }
  for (const name of names)
    as(name, () => sync(peers[name].socket, peers[name].s, {
      throttle: c.Throttled ? THROTTLE_MS : 0, batchUpdates: c.Batching, batchTimeWindow: BATCH_MS,
    }));
  const flat = (o) => {
    const out = {};
    for (const p of c.Paths) out[p] = p === "ua" || p === "ub" ? o.u[p[1]] : o[p];
    return out;
  };
  const flatDiff = (changes) => {
    const out = {};
    for (const [k, v] of Object.entries(changes)) {
      if (k === "u") for (const [k2, v2] of Object.entries(v)) out["u" + k2] = v2.__new;
      else out[k] = v.__new;
    }
    return out;
  };
  return {
    step(act) {
      const [kind, p, a, b] = act;
      if (kind === "Write") as(p, () => { if (a === "ua" || a === "ub") peers[p].s.u[a[1]] = b; else peers[p].s[a] = b; });
      else if (kind === "ThrottleFire") fire(p, THROTTLE_MS);
      else if (kind === "BatchFire") fire(p, BATCH_MS);
      else if (kind === "Deliver") { const [payload] = queue[p + ">" + a].splice(b - 1, 1); as(a, () => peers[a].socket.onmessage({ data: payload })); }
      else if (kind === "Close") { peers[p].socket.readyState = 3; for (const o of names) if (o !== p) queue[o + ">" + p] = []; as(p, () => peers[p].socket.onclose?.()); }
      else if (kind === "Open") { peers[p].socket.readyState = 1; as(p, () => peers[p].socket.onopen?.()); }
      else throw new Error("unknown action " + kind);
    },
    view() {
      const v = { store: {}, queued: {}, btimer: {}, open: {}, chan: {} };
      for (const n of names) {
        v.store[n] = flat(json(peers[n].s));
        v.queued[n] = timers.some((t) => t.peer === n && t.ms === THROTTLE_MS);
        v.btimer[n] = timers.some((t) => t.peer === n && t.ms === BATCH_MS);
        v.open[n] = peers[n].socket.readyState === 1;
      }
      for (const k of Object.keys(queue)) v.chan[k] = queue[k].map((m) => flatDiff(JSON.parse(m).changes));
      return v;
    },
  };
}

const sortKeys = (o) => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o;
const canon = (o) => JSON.stringify(sortKeys(o));
function modelView(st) {
  const chan = {};
  for (const [k, v] of st.chan) { const [a, b] = JSON.parse(k); chan[a + ">" + b] = v.map((d) => (Array.isArray(d) ? {} : d)); }
  return { store: st.store, queued: st.queued, btimer: st.btimer, open: st.open, chan };
}

// Returns null when the build takes every model transition to the model's
// state, else a description of the first divergence.
function replay(constants) {
  const g = stateGraph("SyncPeers", constants);
  const walks = edgeCover(g);
  let steps = 0, edges = 0;
  for (const out of g.edges.values()) edges += out.length;
  for (const walk of walks) {
    const w = world(constants);
    const first = canon(w.view()), want0 = canon(modelView(g.nodes.get(g.init)));
    if (first !== want0) return { divergence: `initial state\n  model ${want0}\n  code  ${first}`, states: g.nodes.size, edges, walks: walks.length, steps };
    const acts = [];
    for (const id of walk) {
      const st = g.nodes.get(id);
      acts.push(JSON.stringify(st.act));
      try { w.step(st.act); } catch (e) { return { divergence: `after ${acts.join(" ")}\n  code cannot take the step: ${e.message}`, states: g.nodes.size, edges, walks: walks.length, steps }; }
      steps++;
      const got = canon(w.view()), want = canon(modelView(st));
      if (got !== want) return { divergence: `after ${acts.join(" ")}\n  model ${want}\n  code  ${got}`, states: g.nodes.size, edges, walks: walks.length, steps };
    }
  }
  return { divergence: null, states: g.nodes.size, edges, walks: walks.length, steps, tlcSeconds: g.seconds };
}

// The constants that describe the code as it is today.
const TODAY = { SnapshotReset: true, ShallowMerge: true, EchoGuard: true };
const base = { Peers: ["A", "B"], Paths: ["x", "ua", "ub"], WritersOf: "any", MaxWrites: 3, MaxFaults: 0, Reorder: false, ...TODAY };
const CONFIGS = [
  ["throttle",          { ...base, Throttled: true,  Batching: false }],
  ["throttle:0",        { ...base, Throttled: false, Batching: false }],
  ["batch",             { ...base, Throttled: false, Batching: true }],
  ["throttle+batch",    { ...base, Throttled: true,  Batching: true, MaxWrites: 2 }],
  ["reorder",           { ...base, Throttled: false, Batching: false, Reorder: true }],
  ["close/open",        { ...base, Throttled: true,  Batching: true, MaxWrites: 2, MaxFaults: 1 }],
  ["3 peers",           { ...base, Peers: ["A", "B", "C"], Paths: ["x", "y"], Throttled: true, Batching: false, MaxWrites: 2 }],
];
// Each of these differs from today's code in one rule; the replay must notice.
const WRONG = [
  ["baseline patched, not reset", { ...base, Throttled: true, Batching: false, SnapshotReset: false }],
  ["deep batch merge",            { ...base, Throttled: false, Batching: true, ShallowMerge: false }],
  ["no echo guard",               { ...base, Throttled: true, Batching: false, EchoGuard: false }],
];

let failed = false;
const t0 = Date.now();
for (const [name, constants] of CONFIGS) {
  const r = replay(constants);
  console.log(`${r.divergence ? "DIVERGED" : "ok      "} ${name.padEnd(16)} ${r.states} states, ${r.edges} transitions, ${r.walks} walks, ${r.steps} JS steps`);
  if (r.divergence) { failed = true; console.log("  " + r.divergence); }
}
if (process.argv.includes("--self-test")) {
  for (const [name, constants] of WRONG) {
    const r = replay(constants);
    console.log(`${r.divergence ? "caught  " : "MISSED  "} wrong model: ${name} (after ${r.steps} JS steps)`);
    if (!r.divergence) failed = true;
    else console.log("  " + r.divergence.split("\n").join("\n  "));
  }
}
console.log(`replay-sync: ${failed ? "FAILED" : "passed"} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);
