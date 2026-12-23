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
import { conformance } from "./graph.mjs";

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
  const dotted = (p) => (p === "ua" || p === "ub" ? "u." + p[1] : p);
  for (const name of names) {
    const options = { throttle: c.Throttled ? THROTTLE_MS : 0, batchUpdates: c.Batching, batchTimeWindow: BATCH_MS };
    // The first peer protects the Blocked paths
    if (name === names[0] && c.Blocked.length) {
      if (process.env.JODS_SYNC_PROTECT === "sensitiveKeys") options.sensitiveKeys = c.Blocked.map(dotted);
      else options.allowKeys = c.Paths.filter((p) => !c.Blocked.includes(p)).map(dotted);
    }
    as(name, () => sync(peers[name].socket, peers[name].s, options));
  }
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

function modelView(st) {
  const chan = {};
  for (const [k, v] of st.chan) { const [a, b] = JSON.parse(k); chan[a + ">" + b] = v.map((d) => (Array.isArray(d) ? {} : d)); }
  return { store: st.store, queued: st.queued, btimer: st.btimer, open: st.open, chan };
}

// The constants that describe the code as it is today.
const TODAY = { FaultAt: "any", ResendOnOpen: false, SnapshotReset: true, ShallowMerge: true, SendLatest: false, EchoGuard: true, Blocked: [], FilterOut: true, FilterIn: true , ...JSON.parse(process.env.JODS_MODEL || "{}") };
// JODS_MODEL='{"Rule":false}' overrides rules, to check a fix against the repaired model before flipping TODAY.
const base = { Peers: ["A", "B"], Paths: ["x", "ua", "ub"], WritersOf: "any", MaxWrites: 2, MaxFaults: 0, Reorder: false, ...TODAY };
const CONFIGS = [
  ["throttle",          { ...base, Throttled: true,  Batching: false, MaxWrites: 3, Paths: ["x", "y"] }],
  ["throttle:0",        { ...base, Throttled: false, Batching: false }],
  ["batch",             { ...base, Throttled: false, Batching: true, MaxWrites: 3 }],
  ["throttle+batch",    { ...base, Throttled: true,  Batching: true, MaxWrites: 2 }],
  ["reorder",           { ...base, Throttled: false, Batching: false, Reorder: true }],
  ["close/open",        { ...base, Throttled: true,  Batching: true, Paths: ["x", "ua"], MaxFaults: 1 }],
  ["protected paths",   { ...base, Throttled: true, Batching: true, Blocked: ["x", "ub"] }],
  ["3 peers",           { ...base, Peers: ["A", "B", "C"], Paths: ["x", "y"], Throttled: true, Batching: false, MaxWrites: 2 }],
];
// Each of these differs from today's code in one rule; the replay must notice.
const WRONG = [
  ["baseline patched, not reset", { ...base, Throttled: true, Batching: false, SnapshotReset: false }],
  ["deep batch merge",            { ...base, Throttled: false, Batching: true, ShallowMerge: false }],
  ["no echo guard",               { ...base, Throttled: true, Batching: false, EchoGuard: false }],
  ["no outgoing filter",          { ...base, Throttled: false, Batching: false, Blocked: ["x"], FilterOut: false }],
  ["no incoming filter",          { ...base, Throttled: false, Batching: false, Blocked: ["x"], FilterIn: false }],
];

await conformance("replay-sync", { module: "SyncPeers", makeWorld: world, modelView, configs: CONFIGS, wrong: WRONG });
