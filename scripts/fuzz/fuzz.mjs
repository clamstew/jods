#!/usr/bin/env node
// Differential fuzzer for jods builds.
//
//   node fuzz.mjs <oldDist> <newDist> [seconds=60] [seed=random] [options]
//
// Generates random programs (as real JS source), runs each one against the
// old build and the new build in *fresh V8 realms* (one realm per program per
// build, so the globalThis / Symbol.for state of the two builds can never
// meet and nothing leaks from one program to the next), and compares the
// serialised traces. On the first difference the program is shrunk and a
// standalone repro file is written and re-checked in two separate node
// processes with real ESM imports.
//
// Options:
//   --jobs N          worker threads (default 2)
//   --replay I        run only program I of the seed (prints both traces if --show)
//   --show            with --replay: print program + old trace
//   --out DIR         where repro files go (default: next to this file, ./repros)
//   --loader esm      load builds with vm.SourceTextModule instead of the fast
//                     linker (slower). `--loader fast,esm` loads old with the
//                     fast linker and new with real ES modules: run it with
//                     old == new to cross-check the linker itself.
//   --no-shrink       report the unshrunk program
//   --profile NAME    force one generator profile (see PROFILES)
//   --max N           stop after N programs
//   --keep-going      do not stop at the first difference (report up to 5)
//   --loose           ignore object identity ids and computed-recompute lines
//   --oracle [2]      single-build bug hunt (only <oldDist> is run): programs get
//                     watcher subscribers and the harness checks invariants after
//                     every step (missed notify, stale computed, stale json()).
//                     `--oracle 2` also allows same-store aliasing/spread.
//   --kind REGEX      with --oracle: only report violations whose kind matches
//   --dense           generator variant: every key present up front, full object
//                     shapes, no deletes (takes the "missing key" family out)
//   --dev             for a published build against a development build: also
//                     generates what the hints look at (what render() returns,
//                     wrong arguments, fields of a computed)
//   --limit N         with --keep-going / --oracle: findings per worker (default 5)
//
// Exit code: 0 = no difference, 1 = difference found, 2 = usage / setup error.

import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { spawnSync } from "node:child_process";

const SELF = fileURLToPath(import.meta.url);
const ENTRIES = ["index.js", "batch.js", "history.js", "element.js"];
// The two names of each step in jods/history. Programs mix them until 5.0 drops the old ones.
const UNDO = ["undo", "back"], REDO = ["redo", "forward"], CAN_UNDO = ["canUndo", "canBack"], CAN_REDO = ["canRedo", "canForward"];

// ---------------------------------------------------------------------------
// PRNG
// ---------------------------------------------------------------------------
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function fmix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
function mix(seed, i) {
  // hash the seed on its own first so nearby seeds give unrelated streams
  return fmix32((fmix32((seed >>> 0) + 0x9e3779b9) + Math.imul(i + 1, 0x9e3779b1)) >>> 0);
}
function makeRng(seed, i) {
  const r = mulberry32(mix(seed, i));
  const R = {
    f: r,
    int: (n) => Math.floor(r() * n),
    range: (a, b) => a + Math.floor(r() * (b - a + 1)),
    chance: (p) => r() < p,
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    w: (table) => {
      let total = 0;
      for (const [w] of table) total += w;
      let x = r() * total;
      for (const [w, v] of table) {
        x -= w;
        if (x < 0) return v;
      }
      return table[table.length - 1][1];
    },
  };
  return R;
}

// ---------------------------------------------------------------------------
// Harness. Runs inside the realm of the build under test. Must be
// self-contained (it is stringified and evaluated in each fresh realm).
// ---------------------------------------------------------------------------
function makeHarness(env) {
  const trace = [];
  const state = { dead: null, overflow: false };
  let depth = 0;
  let tCalls = 0;
  let cCalls = 0;
  const T_BUDGET = env.tBudget || 250;
  const C_BUDGET = env.cBudget || 800;
  const MAX_LINES = env.maxLines || 6000;
  const counts = Object.create(null);
  const ids = new WeakMap();
  let nextId = 1;
  const names = new Map();
  const CV = Symbol.for("jods.cv");
  const micro = [];

  class BudgetError extends Error {}
  BudgetError.prototype.name = "Budget";

  const emit = (s) => {
    if (trace.length < MAX_LINES) trace.push("  ".repeat(depth > 12 ? 12 : depth) + s);
    else if (!state.dead) state.dead = "trace-limit";
  };
  const idOf = (o) => {
    let i = ids.get(o);
    if (!i) ids.set(o, (i = nextId++));
    return i;
  };
  function ser(v, d, stack) {
    const t = typeof v;
    if (v === undefined) return "undefined";
    if (v === null) return "null";
    if (t === "number") return Object.is(v, -0) ? "-0" : String(v);
    if (t === "string") return JSON.stringify(v);
    if (t === "boolean") return String(v);
    if (t === "function") {
      let c = false;
      try {
        c = v[CV] === true;
      } catch {}
      return (c ? "<computed#" : "<fn#") + idOf(v) + ">";
    }
    if (t !== "object") return String(v);
    if (names.has(v)) return "<" + names.get(v) + ">";
    d = d || 0;
    stack = stack || [];
    let tag = "";
    try {
      if (v.__isProxy === true) tag = "P";
    } catch {}
    tag += "#" + idOf(v);
    try {
      if (Object.isFrozen(v)) tag += "F";
    } catch {}
    if (stack.includes(v)) return tag + "^";
    if (d > 7) return tag + "...";
    stack.push(v);
    let out;
    try {
      if (Array.isArray(v)) {
        const parts = [];
        const len = v.length;
        for (let i = 0; i < len && i < 24; i++)
          parts.push(i in v ? ser(v[i], d + 1, stack) : "<hole>");
        if (len > 24) parts.push("...len=" + len);
        const extra = Object.keys(v).filter((k) => !/^(0|[1-9]\d*)$/.test(k));
        for (const k of extra) parts.push(k + ": " + ser(v[k], d + 1, stack));
        out = tag + "[" + parts.join(", ") + "]";
      } else {
        const p = Object.getPrototypeOf(v);
        if (v instanceof Set || v instanceof Map) {
          out = "<" + p.constructor.name + tag + " " + ser([...v], d + 1, stack) + ">";
        } else if (p !== null && p !== Object.prototype && !(tag[0] === "P")) {
          const cn = (p.constructor && p.constructor.name) || "?";
          out =
            "<" + cn + (cn === "Date" ? " " + (isNaN(v) ? "Invalid" : v.toISOString()) : "") + tag + ">";
        } else {
          const parts = [];
          for (const k of Object.keys(v)) parts.push(k + ": " + ser(v[k], d + 1, stack));
          out = tag + "{" + parts.join(", ") + "}";
        }
      }
    } catch (e) {
      out = tag + "<ser threw " + err(e) + ">";
    }
    stack.pop();
    return out;
  }
  function err(e) {
    if (e && typeof e === "object" && typeof e.message === "string") {
      if (e.name === "RangeError" && /call stack/.test(e.message)) state.overflow = true;
      return e.name + ": " + e.message;
    }
    return "non-error " + ser(e);
  }
  const src = (fn) => {
    let s = String(fn).replace(/\s+/g, " ");
    s = s.replace(/^\(\) => /, "");
    if (s[0] === "{" && s[s.length - 1] === "}") s = s.slice(1, -1).trim();
    return s.length > 220 ? s.slice(0, 220) + "..." : s;
  };

  function step(fn) {
    if (state.dead) return;
    emit("> " + src(fn));
    depth++;
    try {
      fn();
    } catch (e) {
      emit("! " + err(e));
    } finally {
      depth--;
    }
    if (orc.on && depth === 0) oracle.check();
  }
  // Top-level expression: log value, never rethrow.
  function show(fn) {
    if (state.dead) return;
    emit("> " + src(fn));
    depth++;
    try {
      emit("= " + ser(fn()));
    } catch (e) {
      emit("! " + err(e));
    } finally {
      depth--;
    }
    if (orc.on && depth === 0) oracle.check();
  }
  // Nested expression (inside subscriber / computed / batch): log and rethrow.
  function log(fn) {
    let v;
    try {
      v = fn();
    } catch (e) {
      emit(src(fn) + " !> " + err(e));
      throw e;
    }
    emit(src(fn) + " -> " + ser(v));
    return v;
  }
  // Subscriber / render / setter invocation.
  function T(name, args, body) {
    if (state.dead === "budget") throw new BudgetError("dead");
    const n = (counts[name] = (counts[name] || 0) + 1);
    if (++tCalls > T_BUDGET) {
      state.dead = "budget";
      emit(name + " BUDGET");
      throw new BudgetError("subscriber call budget");
    }
    const parts = [];
    for (let i = 0; i < args.length; i++) parts.push(ser(args[i]));
    emit(name + "#" + n + "(" + parts.join(", ") + ")");
    depth++;
    try {
      return body(n);
    } catch (e) {
      depth--;
      emit(name + "#" + n + " threw " + err(e));
      depth++;
      throw e;
    } finally {
      depth--;
    }
  }
  // Computed evaluation.
  function C(name, body) {
    if (state.dead === "budget") throw new BudgetError("dead");
    const n = (counts[name] = (counts[name] || 0) + 1);
    if (++cCalls > C_BUDGET) {
      state.dead = "budget";
      emit(name + " BUDGET");
      throw new BudgetError("computed call budget");
    }
    emit(name + " compute#" + n);
    depth++;
    try {
      const v = body(n);
      emit("=> " + ser(v));
      return v;
    } catch (e) {
      emit("=> threw " + err(e));
      throw e;
    } finally {
      depth--;
    }
  }
  function tick() {
    let guard = 0;
    while (micro.length && guard++ < 200) {
      const f = micro.shift();
      emit("microtask");
      depth++;
      try {
        f();
      } catch (e) {
        emit("! " + err(e));
      } finally {
        depth--;
      }
    }
  }
  const queueMicrotask = (f) => {
    micro.push(f);
  };
  const consoleStub = {};
  for (const m of ["log", "warn", "error", "info", "debug", "trace"])
    consoleStub[m] = (...a) => {
      const parts = [];
      for (const x of a) {
        try {
          parts.push(x && typeof x === "object" && typeof x.message === "string" ? err(x) : ser(x));
        } catch {
          parts.push("?");
        }
      }
      // The hints themselves are the one allowed difference of a development build
      if (/^"?\[jods(\/element)?\] /.test(parts[0])) return;
      emit("console." + m + " " + parts.join(" "));
    };
  class HTMLElementStub {
    getAttribute() {
      return null;
    }
    setAttribute() {}
    attachShadow() {
      return this;
    }
    addEventListener() {}
    get firstElementChild() {
      return null;
    }
    get childNodes() {
      return [];
    }
    get textContent() {
      return "";
    }
    replaceChildren(...n) {
      emit("replaceChildren " + n.length);
    }
  }
  const name = (o, n) => {
    if (o && typeof o === "object") names.set(o, n);
    return o;
  };
  // ---- optional single-build oracles (--oracle) ----
  const orc = { lib: null, watches: [], fresh: new Map(), on: false };
  const ser0 = (v) => ser(v).replace(/P?#\d+F?/g, "");
  const sortKeys = (v, seen) => {
    if (!v || typeof v !== "object") return v;
    seen = seen || new Map();
    if (seen.has(v)) return seen.get(v);
    if (Array.isArray(v)) {
      const a = [];
      seen.set(v, a);
      for (let i = 0; i < v.length; i++) a[i] = sortKeys(v[i], seen);
      return a;
    }
    const o = {};
    seen.set(v, o);
    for (const k of Object.keys(v).sort()) o[k] = sortKeys(v[k], seen);
    return o;
  };
  const deepEval = (v, S, seen) => {
    if (typeof v === "function" && v[CV] === true) return v.call(S);
    if (!v || typeof v !== "object") return v;
    seen = seen || new Map();
    if (seen.has(v)) return seen.get(v);
    const out = Array.isArray(v) ? [] : {};
    seen.set(v, out);
    if (Array.isArray(v)) for (let i = 0; i < v.length; i++) out[i] = deepEval(v[i], S, seen);
    else for (const k of Object.keys(v)) out[k] = deepEval(v[k], S, seen);
    return out;
  };
  const oracle = {
    lib(l) {
      orc.lib = l;
      orc.on = true;
    },
    fresh(c, fn) {
      orc.fresh.set(c, fn);
    },
    watch(S, nm, keys) {
      const w = { S, nm, seen: null, keyW: [] };
      orc.watches.push(w);
      S.subscribe(() => {
        w.seen = ser0(S.getState());
      });
      for (const k of keys) {
        const kw = { k, seen: null };
        w.keyW.push(kw);
        S.subscribe(() => {
          try {
            kw.seen = ser0(S[k]);
          } catch (e) {
            kw.seen = "!";
          }
        });
      }
    },
    check() {
      if (!orc.on || state.dead) return;
      try {
        if (orc.lib.isBatchActive()) return;
      } catch {
        return;
      }
      const d0 = depth;
      depth = 1;
      for (const w of orc.watches) {
        let st;
        let now;
        try {
          st = w.S.getState();
          now = ser0(st);
        } catch {
          continue;
        }
        if (w.seen !== now) {
          emit("ORACLE missed-notify-global: getState() subscriber of " + w.nm + " last saw " + w.seen + " but state is now " + now);
          w.seen = now;
        }
        for (const kw of w.keyW) {
          let v;
          try {
            v = ser0(w.S[kw.k]);
          } catch {
            v = "!";
          }
          if (state.dead) return void (depth = d0);
          if (kw.seen !== v) {
            emit("ORACLE missed-notify-key: subscriber reading " + w.nm + "." + kw.k + " last saw " + kw.seen + " but value is now " + v);
            kw.seen = v;
          }
        }
        for (const k of Object.keys(st)) {
          const def = st[k];
          if (typeof def !== "function" || !orc.fresh.has(def)) continue;
          let cached, fresh;
          try {
            cached = ser0(w.S[k]);
            fresh = ser0(orc.fresh.get(def).call(w.S));
          } catch {
            continue;
          }
          if (state.dead) return void (depth = d0);
          if (cached !== fresh) emit("ORACLE stale-computed: " + w.nm + "." + k + " returns " + cached + " but a fresh evaluation gives " + fresh);
        }
        try {
          const a = ser0(sortKeys(orc.lib.json(w.S)));
          const b = ser0(sortKeys(deepEval(st, w.S)));
          if (state.dead) return void (depth = d0);
          if (a !== b) emit("ORACLE stale-json: json(" + w.nm + ") is " + a + " but state is " + b);
        } catch {}
      }
      depth = d0;
    },
  };
  const finish = () => {
    if (micro.length) emit("pending microtasks: " + micro.length);
    if (state.dead) emit("DEAD " + state.dead);
    return { trace, dead: state.dead, overflow: state.overflow };
  };
  return {
    api: { step, show, log, T, C, tick, name, oracle },
    trace,
    state,
    emit,
    err,
    finish,
    queueMicrotask,
    consoleStub,
    HTMLElementStub,
  };
}

const API_NAMES =
  "store, json, computed, onUpdate, isBatchActive, isComputed, diff, " +
  "batch, beginBatch, commitBatch, history, JodsElement, step, show, log, T, C, tick, name, oracle";

// ---------------------------------------------------------------------------
// Program generator. A program is a small tree whose leaves are JS statement
// strings; emitProgram() renders it to source. Lists are the unit of shrinking.
// ---------------------------------------------------------------------------
const PROFILES = ["mixed", "core", "computed", "batch", "arrays", "history", "element", "reentrant", "tiny", "identity"];

const STYLES = {
  z: { head: "() =>", args: "[]" },
  s: { head: "(state) =>", args: "[state]", st: "state" },
  bare: { head: "state =>", args: "[state]", st: "state" },
  sp: { head: "(state, prev) =>", args: "[state, prev]", st: "state", pv: "prev" },
  rest: { head: "(...args) =>", args: "args", st: "args[0]", pv: "args[1]" },
  def: { head: "(state = null, prev) =>", args: "[state, prev]", st: "state", pv: "prev" },
  def2: { head: "(state, prev = state) =>", args: "[state, prev]", st: "state", pv: "prev" },
  args: { fn: 1, head: "function ()", args: "arguments", st: "arguments[0]", pv: "arguments[1]" },
  fn2: { fn: 1, head: "function (state, prev)", args: "[state, prev]", st: "state", pv: "prev" },
  destr: { head: "({ a }, prev) =>", args: "[a, prev]", pv: "prev" },
};

export function genProgram(seed, index, forceProfile, gopts = {}) {
  const R = makeRng(seed, index);
  const dense = !!gopts.dense; // every key present, full object shapes, no deletes
  const safe = gopts.oracle ? gopts.oracle : 0; // 1 = strict safe, 2 = allow same-store aliasing/spread
  const profile = forceProfile || R.w([[6, "mixed"], [4, "core"], [3, "computed"], [3, "batch"], [2, "arrays"], [2, "history"], [2, "element"], [3, "reentrant"], [3, "tiny"], [2, "identity"]]);
  const is = (p) => profile === p;
  const P = { seed, index, profile, shared: [], comps: [], stores: [], fns: [], elems: [], main: [], epi: [], loadAll: R.chance(0.3) };

  const nStores = safe === 2 ? 1 : is("tiny") ? R.w([[3, 1], [1, 2]]) : R.w([[5, 1], [5, 2], [1, 3]]);
  const SN = ["A", "B", "D"].slice(0, nStores);
  const useHist = is("history") || (!is("tiny") && !is("core") && R.chance(0.15));
  const useElem = is("element") || (!is("tiny") && !is("core") && R.chance(0.1));
  const useBatch = is("batch") || (!is("core") ? R.chance(0.5) : R.chance(0.25));
  let nComps = is("computed") ? R.range(2, 5) : is("tiny") ? R.w([[2, 0], [2, 1], [1, 2]]) : R.w([[3, 0], [3, 1], [3, 2], [2, 3]]);
  const nFns = is("tiny") ? R.range(1, 2) : is("reentrant") ? R.range(2, 5) : R.range(1, 5);

  if (safe) nComps = Math.min(nComps, 3); // fixed keys c1->ca, c2->cb, c3->cc: no self/cyclic references
  const fixedKey = (c) => ["ca", "cb", "cc"][(+c.slice(1) - 1) % 3];
  // ---- values -----------------------------------------------------------
  const prim = () =>
    R.w([[10, () => String(R.int(4))], [3, () => R.pick(['"x"', '"y"', '""'])], [2, () => R.pick(["true", "false"])], [1.5, () => "null"], [1.5, () => "undefined"], [0.7, () => "NaN"], [0.7, () => "-0"], [0.5, () => "0"]])();
  const model = {};
  for (const s of SN) model[s] = { prim: [], obj: [], arr: [], oarr: [], comp: [] };
  const anyStore = () => R.pick(SN);
  const otherStore = (s) => (SN.length > 1 && R.chance(0.8) ? R.pick(SN.filter((x) => x !== s)) : s);
  const keyOf = (s, kind, universe) => (model[s][kind].length && R.chance(0.85) ? R.pick(model[s][kind]) : R.pick(universe));
  const pk = (s) => keyOf(s, "prim", ["a", "b", "c", "n", "d"]);
  const ok = (s) => keyOf(s, "obj", ["o", "p"]);
  const ak = (s) => keyOf(s, "arr", ["l"]);
  const mk = (s) => keyOf(s, "oarr", ["m"]);
  const ck = (s) => keyOf(s, "comp", ["ca", "cb", "cc"]);
  const sharedNames = [];
  const objVal = (depth = 0, allowAlias = true) => (safe === 1 ? (allowAlias = false) : 0,
    R.w([
      [dense ? 0 : 6, () => `{ x: ${prim()}, y: ${prim()} }`],
      [dense ? 0 : 4, () => `{ x: ${prim()}, z: { k: ${prim()} } }`],
      [dense ? 0 : 3, () => `{ x: ${prim()}, q: [${prim()}, ${prim()}] }`],
      [dense ? 0 : 1.5, () => `{}`],
      [1, () => `{ y: ${prim()}, x: ${prim()}, z: { k: ${prim()}, j: ${prim()} }, q: [] }`],
      [dense ? 8 : 0, () => `{ x: ${prim()}, y: ${prim()}, z: { k: ${prim()} }, q: [${prim()}] }`],
      [allowAlias ? 3 : 0, () => { const s = anyStore(); return `${s}.${ok(s)}`; }],
      [allowAlias && sharedNames.length ? 3 : 0, () => R.pick(sharedNames)],
      [allowAlias ? 1 : 0, () => { const s = anyStore(); return `{ ...${s}.${ok(s)}, y: ${prim()} }`; }],
      [allowAlias && compNames.length && !safe ? 1.5 : 0, () => `{ x: ${prim()}, cx: ${R.pick(compNames)} }`],
      [allowAlias ? 0.5 : 0, () => { const s = anyStore(); return `${s}.${mk(s)}[0]`; }],
    ])());
  const arrVal = (allowAlias = true) => (safe === 1 ? (allowAlias = false) : 0,
    R.w([
      [6, () => `[${Array.from({ length: R.range(1, 4) }, prim).join(", ")}]`],
      [1.5, () => `[]`],
      [1, () => `[3, 1, 2]`],
      [allowAlias ? 2 : 0, () => { const s = anyStore(); return `${s}.${ak(s)}`; }],
      [allowAlias ? 1 : 0, () => { const s = anyStore(); return `[...${s}.${ak(s)}, ${prim()}]`; }],
      [allowAlias || safe ? 1 : 0, () => { const s = anyStore(); return `${s}.${ak(s)}.slice(1)`; }],
    ])());
  const oarrVal = (allowAlias = true) => (safe === 1 ? (allowAlias = false) : 0,
    R.w([
      [5, () => `[${Array.from({ length: R.range(1, 3) }, (_, i) => `{ id: ${i + 1}, v: ${prim()} }`).join(", ")}]`],
      [1, () => `[]`],
      [allowAlias ? 1.5 : 0, () => { const s = anyStore(); return `${s}.${mk(s)}`; }],
      [allowAlias ? 1 : 0, () => { const s = anyStore(); return `[${s}.${ok(s)}, { id: 9, v: ${prim()} }]`; }],
      [allowAlias ? 1 : 0, () => { const s = anyStore(); return `${s}.${mk(s)}.filter((e) => e.v)`; }],
    ])());

  // ---- shared raw objects -----------------------------------------------
  if (safe ? false : !is("tiny") ? R.chance(is("identity") ? 0.9 : 0.35) : R.chance(0.1)) {
    const n = R.range(1, 2);
    for (let i = 1; i <= n; i++) {
      const nm = "sh" + i;
      P.shared.push({ name: nm, code: R.w([[4, () => `{ x: ${prim()}, y: ${prim()} }`], [2, () => `{ x: ${prim()}, z: { k: ${prim()} } }`], [1, () => `{ x: 1, q: [1, 2] }`]])() });
      sharedNames.push(nm);
    }
    if (R.chance(0.08)) P.shared.push({ name: "cyc", code: `{ x: 1 }`, post: "cyc.self = cyc" }), sharedNames.push("cyc");
  }

  // ---- computed definitions (bodies filled in after stores are known) ----
  const compNames = [];
  for (let i = 1; i <= nComps; i++) compNames.push("c" + i);

  // ---- stores ------------------------------------------------------------
  const compPlacedInit = new Map(); // comp name -> [store, key]
  for (const s of SN) {
    const entries = [];
    const add = (key, code, kind) => {
      entries.push({ key, code });
      if (kind) model[s][kind].push(key);
    };
    if (dense) for (const k of ["d", "e"]) add(k, prim(), "prim");
    if (dense || R.chance(0.92)) add("a", prim(), "prim");
    if (dense || R.chance(0.7)) add("b", prim(), "prim");
    if (dense || R.chance(0.4)) add("c", prim(), "prim");
    if (dense || R.chance(0.55)) add("n", String(R.int(3)), "prim");
    if (dense || R.chance(is("arrays") ? 0.5 : 0.7)) add("o", objVal(0, false), "obj");
    if (dense || R.chance(0.3)) add("p", sharedNames.length && R.chance(0.5) ? R.pick(sharedNames) : objVal(0, false), "obj");
    if (sharedNames.length && R.chance(0.5) && !entries.some((e) => e.key === "o")) add("o", R.pick(sharedNames), "obj");
    if (dense || R.chance(is("arrays") ? 0.95 : 0.5)) add("l", arrVal(false), "arr");
    if (dense || R.chance(is("arrays") ? 0.7 : 0.25)) add("m", oarrVal(false), "oarr");
    for (const c of compNames) {
      if (!compPlacedInit.has(c) && R.chance(0.35)) {
        const key = safe ? fixedKey(c) : R.pick(["ca", "cb", "cc"].filter((k) => !entries.some((e) => e.key === k)).concat(["ca"]));
        if (entries.some((e) => e.key === key)) continue;
        add(key, c, "comp");
        compPlacedInit.set(c, [s, key]);
      }
    }
    // shuffle entry order a bit (key order is observable)
    for (let i = entries.length - 1; i > 0; i--) if (R.chance(0.3)) { const j = R.int(i + 1); [entries[i], entries[j]] = [entries[j], entries[i]]; }
    P.stores.push({ name: s, entries });
  }

  const compHome = {};
  const compUseThis = {};
  for (const c of compNames) {
    compHome[c] = compPlacedInit.has(c) ? compPlacedInit.get(c)[0] : anyStore();
    compUseThis[c] = R.chance(0.3);
  }
  // ---- read expressions ---------------------------------------------------
  const readExpr = (s, o = {}) =>
    R.w([
      [10, () => `${s}.${pk(s)}`],
      [5, () => `${s}.${ok(s)}.x`],
      [2, () => `${s}.${ok(s)}?.z?.k`],
      [2, () => `${s}.${ok(s)}`],
      [1, () => `${s}.${ok(s)}?.q?.length`],
      [1, () => `${s}.${ok(s)}?.cx`],
      [3, () => `${s}.${ak(s)}.length`],
      [2, () => `${s}.${ak(s)}[${R.int(3)}]`],
      [2, () => `${s}.${ak(s)}.join()`],
      [1, () => `${s}.${ak(s)}`],
      [1.5, () => `${s}.${mk(s)}.map((e) => e.v)`],
      [1, () => `${s}.${mk(s)}[${R.int(2)}]?.v`],
      [compNames.length ? 6 : 0.5, () => `${s}.${ck(s)}`],
      [compNames.length ? 2.5 : 0, () => `${R.pick(compNames)}()`],
      [1, () => `Object.keys(${s})`],
      [0.6, () => `Reflect.ownKeys(${s})`],
      [0.3, () => `(() => { const ks = []; for (const k in ${s}) ks.push(k); return ks; })()`],
      [0.5, () => `r1?.x`],
      [0.4, () => `r2?.length`],
      [o.noWhole ? 0 : 0.4, () => `JSON.stringify(json(${s}))`],
      [1, () => `Object.keys(${s}.${ok(s)})`],
      [1, () => `"${R.pick(["a", "b", "d", "o", "ca", "l"])}" in ${s}`],
      [0.7, () => `"${R.pick(["x", "y", "z"])}" in ${s}.${ok(s)}`],
      [o.noWhole ? 0 : 1, () => `JSON.stringify(${s})`],
      [0.7, () => `JSON.stringify(${s}.${ok(s)})`],
      [o.noWhole ? 0 : 0.7, () => `({ ...${s} })`],
      [o.noWhole ? 0 : 2, () => `${s}.getState()`],
      [o.noWhole ? 0 : 2.5, () => `json(${s})`],
      [o.noWhole ? 0 : 0.4, () => `${s}.toJSON()`],
      [0.4, () => `json(${s}.${ok(s)})`],
      [0.4, () => `${s}.${ok(s)} === ${s}.${R.pick(["o", "p"])}`],
      [0.3, () => `Object.getOwnPropertyDescriptor(${s}, "${R.pick(["a", "o", "ca"])}")?.value`],
      [0.3, () => `Object.entries(${s}.${ok(s)})`],
      [gopts.dev ? 6 : 0, () => devExpr(s)],
      [histNames.length ? 1.2 : 0, () => { const h = R.pick(histNames); return R.pick([`${h}?.${R.pick(CAN_UNDO)}`, `${h}?.${R.pick(CAN_REDO)}`, `${h}?.currentIndex`, `${h}?.entries.length`, `${h}?.getCurrentIndex()`]); }],
    ])();
  // ---- what the hints of a development build look at ----
  const devExpr = (s) => {
    const c = compNames.length ? R.pick(compNames) : "computed(() => 1)";
    return R.pick([
      `"value" in ${c}`, `${c}.value`, `typeof ${c}.set`, `Object.getOwnPropertyNames(${c}).join()`,
      `Reflect.set(${s}, "${ck(s)}", ${prim()})`, `typeof store(${s})`, `typeof store(${s}.${ok(s)})`,
      `typeof store([${s}.${pk(s)}])`, `typeof store(new Map())`, `typeof store(null)`, `typeof computed(${prim()})`,
      `typeof onUpdate(${s}.${ok(s)}, () => {})`, `typeof onUpdate(() => {}, ${s})`, `json({ v: ${c} })`,
    ]);
  };
  const viewExpr = (s) => {
    const value = () => R.pick([`${s}.${ak(s)}`, `${s}.${mk(s)}`, `${s}.${ok(s)}`, `${s}.${pk(s)}`, s, "{ then() { log(() => 1); } }", ...compNames]);
    const tpl = () => `{ [Symbol.for("jods.render")]() {}, strings: ["<p .x=", ">", "</p>"], values: [${value()}, ${value()}] }`;
    return R.pick([tpl, tpl, () => `[${tpl()}, ${value()}]`, value, () => `"<b>x</b>"`])();
  };
  const condExpr = (s) =>
    R.w([
      [4, () => `${s}.${pk(s)}`],
      [3, () => `${s}.${pk(s)} === ${prim()}`],
      [2, () => `${s}.n > 1`],
      [1.5, () => `${s}.${ok(s)}?.x`],
      [1.5, () => `${s}.${ak(s)}.length > ${R.int(3)}`],
      [1, () => `"${R.pick(["a", "b", "d", "o"])}" in ${s}`],
      [compNames.length ? 1.5 : 0, () => `${s}.${ck(s)}`],
    ])();

  // ---- write statements -----------------------------------------------------
  // lite = prefer simple root/nested prim writes (used inside subscribers).
  const writeStmt = (s, lite) =>
    R.w([
      [lite ? 14 : 9, () => `${s}.${pk(s)} = ${prim()}`],
      [2, () => `${s}.n = (${s}.n | 0) + 1`],
      [1, () => `${s}.n++`],
      [lite ? 1 : 3, () => `${s}.${ok(s)} = ${objVal()}`],
      [lite ? 3 : 6, () => `${s}.${ok(s)}.${R.pick(["x", "x", "y"])} = ${prim()}`],
      [1.5, () => `${s}.${ok(s)}.z = { k: ${prim()} }`],
      [2, () => `${s}.${ok(s)}.z.k = ${prim()}`],
      [1, () => `${s}.${ok(s)}.q.push(${prim()})`],
      [0.7, () => `${s}.${ok(s)}.w = ${prim()}`],
      [lite ? 0.5 : 2, () => `${s}.${ak(s)} = ${arrVal()}`],
      [lite ? 0.3 : 1, () => `${s}.${mk(s)} = ${oarrVal()}`],
      [(is("arrays") ? 3 : 1) * 3, () => `${s}.${ak(s)}.push(${R.chance(0.3) ? prim() + ", " + prim() : prim()})`],
      [(is("arrays") ? 3 : 1) * 1, () => `${s}.${ak(s)}.pop()`],
      [(is("arrays") ? 3 : 1) * 0.7, () => `${s}.${ak(s)}.shift()`],
      [(is("arrays") ? 3 : 1) * 0.7, () => `${s}.${ak(s)}.unshift(${prim()})`],
      [(is("arrays") ? 3 : 1) * 1, () => `${s}.${ak(s)}.splice(${R.int(3)}, ${R.int(3)}${R.chance(0.5) ? ", " + prim() : ""})`],
      [(is("arrays") ? 3 : 1) * 0.6, () => `${s}.${ak(s)}.sort()`],
      [(is("arrays") ? 3 : 1) * 0.6, () => `${s}.${ak(s)}.reverse()`],
      [(is("arrays") ? 3 : 1) * 1.5, () => `${s}.${ak(s)}[${R.int(4)}] = ${prim()}`],
      [(is("arrays") ? 3 : 1) * 1, () => `${s}.${ak(s)}.length = ${R.int(4)}`],
      [(is("arrays") ? 3 : 1) * 0.3, () => `${s}.${ak(s)}.fill(${prim()})`],
      [dense ? 0 : (is("arrays") ? 3 : 1) * 0.4, () => `delete ${s}.${ak(s)}[${R.int(3)}]`],
      [(is("arrays") ? 3 : 1) * 1.5, () => `${s}.${mk(s)}[${R.int(2)}].v = ${prim()}`],
      [(is("arrays") ? 3 : 1) * 1, () => `${s}.${mk(s)}.push({ id: ${R.range(3, 9)}, v: ${prim()} })`],
      [(is("arrays") ? 3 : 1) * 0.5, () => `${s}.${mk(s)}.sort((x, y) => y.id - x.id)`],
      [(is("arrays") ? 3 : 1) * 0.5, () => `${s}.${mk(s)}[${R.int(2)}] = { id: 7, v: ${prim()} }`],
      [(is("arrays") ? 3 : 1) * 0.4, () => `${s}.${mk(s)}.splice(0, 1)`],
      [dense ? 0 : lite ? 0.7 : 2.5, () => `delete ${s}.${R.chance(0.7) ? pk(s) : R.pick([ok(s), ak(s), ck(s)])}`],
      [dense ? 0 : 1.2, () => `delete ${s}.${ok(s)}.${R.pick(["x", "y", "z", "q", "cx"])}`],
      [dense ? 0 : 0.5, () => `delete ${s}.${ok(s)}.z.k`],
      [lite ? 1 : 3.5, () => `log(() => ${s}.setState(${partial(s)}))`],
      [compNames.length ? (lite ? 0.4 : 2.5) : 0, () => { const c = R.pick(compNames); return `${safe ? compHome[c] : s}.${safe ? fixedKey(c) : R.pick(["ca", "cb", "cc"])} = ${c}`; }],
      [compNames.length && !safe ? (lite ? 0.2 : 1) : 0, () => `${s}.${ok(s)}.cx = ${R.pick(compNames)}`],
      [compNames.length ? 1.2 : 0.1, () => `${s}.${ck(s)} = ${prim()}`],
      [compNames.length ? (lite ? 0.2 : 0.8) : 0, () => `log(() => ${R.pick(compNames)}())`],
      [lite ? 0.3 : 1, () => `${s}.d = ${prim()}`],
      [lite ? 0.2 : 0.8, () => `r1 = ${s}.${ok(s)}`],
      [lite ? 0.2 : 0.6, () => `r2 = ${s}.${ak(s)}`],
      [0.5, () => `if (r1) r1.x = ${prim()}`],
      [0.4, () => `r2?.push(${prim()})`],
      [dense ? 0 : 0.2, () => `if (r1) delete r1.x`],
      [lite ? 0.1 : 0.4, () => `${s}.${pk(s)} = ${objVal()}`],
      [lite ? 0.1 : 0.3, () => `${s}.${ok(s)} = ${prim()}`],
      // A list that becomes an object, and back
      [safe || dense ? 0 : lite ? 0.1 : 0.6, () => `${s}.${R.pick([ak(s), mk(s)])} = ${objVal()}`],
      [safe || dense ? 0 : lite ? 0.1 : 0.6, () => `${s}.${ok(s)} = ${arrVal()}`],
      [safe || dense ? 0 : lite ? 0.1 : 0.4, () => `${s}.${ok(s)}.q = { ${R.int(2)}: ${prim()} }`],
      [lite ? 0.2 : 0.6, () => `Object.assign(${s}, { ${pk(s)}: ${prim()}, ${pk(s)}: ${prim()} })`],
      [0.4, () => `Object.assign(${s}.${ok(s)}, { x: ${prim()}, y: ${prim()} })`],
      [safe ? 0 : 0.15, () => `${s}.${pk(s)} = ${R.pick(["new Date(0)", "() => 1", "new (class K {})()", "Symbol.for('s')", "10n"])}`],
    ])();
  const partial = (s) =>
    R.w([
      [5, () => `{ ${pk(s)}: ${prim()} }`],
      [5, () => `{ ${pk(s)}: ${prim()}, ${pk(s)}: ${prim()} }`],
      [2, () => `{ ${ok(s)}: ${objVal()} }`],
      [1.5, () => `{ ${ak(s)}: ${arrVal()}, ${pk(s)}: ${prim()} }`],
      [1, () => `{}`],
      [compNames.length ? 1.5 : 0.2, () => `{ ${ck(s)}: ${prim()}, ${pk(s)}: ${prim()} }`],
      [compNames.length ? 1 : 0, () => { const c = R.pick(compNames); return safe && compHome[c] !== s ? `{ ${pk(s)}: ${prim()} }` : `{ ${safe ? fixedKey(c) : R.pick(["ca", "cb"])}: ${c} }`; }],
      [1, () => `{ d: ${prim()}, e: ${prim()} }`],
      [0.7, () => `${s}.getState()`],
      [safe ? 0 : 0.5, () => `json(${otherStore(s)})`],
      [0.15, () => `null`],
    ])();

  // ---- history / element / subscription plans ------------------------------
  const histNames = [];
  const histPlan = [];
  if (useHist) {
    const n = R.w([[4, 1], [1, 2]]);
    for (let i = 1; i <= n; i++) {
      histNames.push("h" + i);
      histPlan.push({ h: "h" + i, store: anyStore(), opts: R.w([[5, ""], [1, ", { maxEntries: 3 }"], [0.4, ", { active: false }"]]) });
    }
  }
  const nSubs = is("tiny") ? R.range(1, 2) : R.range(1, Math.min(6, nFns + 2));
  const fnNames = Array.from({ length: nFns }, (_, i) => "f" + (i + 1));
  const subPlan = [];
  for (let i = 1; i <= nSubs; i++) {
    const fn = R.pick(fnNames);
    subPlan.push({ u: "u" + i, fn, store: null, how: R.w([[10, "sub"], [2.5, "skip"], [2, "onUpdate"]]) });
  }
  const dynHandles = ["u7", "u8"]; // assigned from inside subscribers

  // ---- function (subscriber) bodies -----------------------------------------
  const fnHome = {};
  for (const f of fnNames) fnHome[f] = anyStore();
  for (const sp of subPlan) sp.store = R.chance(0.85) ? fnHome[sp.fn] : anyStore();

  const bodyStmt = (f, st, home, depth) => {
    const s = R.chance(0.82) ? home : otherStore(home);
    const selfHandles = subPlan.filter((x) => x.fn === f).map((x) => x.u);
    const anyHandle = () => R.pick(subPlan.map((x) => x.u).concat(dynHandles));
    const re = is("reentrant");
    return R.w([
      [14, () => `log(() => ${readExpr(s)})`],
      [depth < 2 ? 4 : 0, () => ({ k: "if", cond: R.chance(0.2) ? `n ${R.pick([">", "<", "==="])} ${R.range(1, 3)}` : condExpr(s), then: [`log(() => ${readExpr(s)})`], else: R.chance(0.7) ? [`log(() => ${readExpr(R.chance(0.7) ? s : otherStore(s))})`] : [] })],
      [st.st ? 2 : 0, () => `log(() => ${st.st}.${R.pick(["a", "b", "n", "o", "ca"])})`],
      [st.st && st.pv ? 1.5 : 0, () => R.pick([`log(() => ${st.st} === ${st.pv})`, `log(() => ${st.pv} && ${st.st}.o === ${st.pv}.o)`, `log(() => ${st.st}.o === ${home}.getState().o)`])],
      [st.st ? 1.2 : 0, () => R.pick([`${st.st}.a = "mut"`, `${st.st}.zz = n`, `delete ${st.st}.b`])],
      [st.pv ? 0.8 : 0, () => R.pick([`if (${st.pv}) ${st.pv}.a = "mutp"`, `if (${st.pv}) ${st.pv}.zz = n`])],
      [st.st && !safe ? 0.3 : 0, () => `if (${st.st}.o) ${st.st}.o.x = "mutn"`],
      [2, () => `log(() => ${s}.getState())`],
      [2, () => `log(() => json(${s}))`],
      [re ? 6 : 2.2, () => writeStmt(s, true)],
      [re ? 2 : 0.8, () => ({ k: "if", cond: `${s}.n < ${R.range(2, 4)}`, then: [`${s}.n = (${s}.n | 0) + 1`], else: [] })],
      [re ? 1.5 : 0.6, () => ({ k: "if", cond: `n === ${R.range(1, 3)}`, then: [writeStmt(s, true)], else: [] })],
      [1, () => `throw new Error("${f}")`],
      [depth < 2 ? 0.6 : 0, () => ({ k: "try", body: [writeStmt(s, true), R.chance(0.5) ? `throw new Error("${f}t")` : writeStmt(otherStore(s), true)] })],
      [1.2, () => ({ k: "if", cond: R.chance(0.5) ? `n === ${R.range(1, 3)}` : condExpr(s), then: [`throw new Error("${f}")`], else: [] })],
      [selfHandles.length ? (re ? 3 : 1.5) : 0, () => (R.chance(0.6) ? `${R.pick(selfHandles)}?.()` : { k: "if", cond: R.chance(0.5) ? `n === ${R.range(1, 3)}` : condExpr(s), then: [`${R.pick(selfHandles)}?.()`], else: [] })],
      [re ? 3 : 1.5, () => (R.chance(0.6) ? `${anyHandle()}?.()` : { k: "if", cond: R.chance(0.5) ? `n === ${R.range(1, 3)}` : condExpr(s), then: [`${anyHandle()}?.()`], else: [] })],
      [re ? 2.5 : 1, () => { const h = R.pick(dynHandles); const g = R.pick(fnNames); return R.chance(0.8) ? { k: "if", cond: `!${h}`, then: [`${h} = ${s}.subscribe(${g}${R.chance(0.25) ? ", { skipInitialCall: true }" : ""})`], else: [] } : `${h} = ${s}.subscribe(${g})`; }],
      [useBatch && depth < 2 ? 1 : 0, () => ({ k: "batch", store: s, body: [writeStmt(s, true), writeStmt(R.chance(0.7) ? s : otherStore(s), true)] })],
      [histNames.length ? 0.4 : 0, () => `${R.pick(histNames)}?.${R.pick([...UNDO, ...REDO])}()`],
    ])();
  };
  for (const f of fnNames) {
    const style = R.w([[35, "z"], [9, "s"], [20, "sp"], [4, "bare"], [6, "rest"], [4, "def"], [3, "def2"], [8, "args"], [4, "fn2"], [3, "destr"]]);
    const st = STYLES[style];
    const n = R.w([[1, 0], [5, 1], [5, 2], [3, 3], [1.5, 4]]);
    const stmts = [];
    if (compNames.length && R.chance(0.08)) stmts.push(`log(() => ${R.pick(compNames)}())`); // computed-only reader
    else for (let i = 0; i < n; i++) stmts.push(bodyStmt(f, st, fnHome[f], 0));
    P.fns.push({ name: f, style, stmts });
  }

  // ---- computed bodies -------------------------------------------------------
  compNames.forEach((c, ci) => {
    const placed = compPlacedInit.get(c);
    const home = compHome[c];
    const useThis = compUseThis[c];
    const atom = () => {
      const s = R.chance(0.8) ? home : otherStore(home);
      const base = useThis && s === home && R.chance(0.8) ? "this" : s;
      return R.w([
        [10, () => `${base}.${pk(s)}`],
        [4, () => `${base}.${ok(s)}?.x`],
        [1.5, () => `${base}.${ok(s)}?.z?.k`],
        [2, () => `${base}.${ak(s)}?.length`],
        [1.5, () => `${base}.${ak(s)}?.join()`],
        [1, () => `${base}.${ak(s)}?.[${R.int(3)}]`],
        [1, () => `${base}.${mk(s)}?.map((e) => e.v).join()`],
        [safe ? (ci > 0 ? 4 : 0) : ci > 0 ? 4 : 1, () => { const k = safe ? fixedKey(compNames[R.int(ci)]) : R.pick(["ca", "cb", "cc"]); return `${base}.${placed && placed[1] === k && s === home ? pk(s) : k}`; }],
        [0.8, () => `("${R.pick(["a", "b", "d"])}" in ${base})`],
        [0.6, () => `Object.keys(${base}.${ok(s)} || {}).length`],
        [0.4, () => `Object.keys(${base}).length`],
        [0.6, () => `${s}.getState().${pk(s)}`],
        [1, () => `json(${s}).${pk(s)}`],
        [histNames.length && !safe ? 0.8 : 0, () => `${R.pick(histNames)}?.${R.pick(CAN_UNDO)}`],
        [ci > 0 ? 0.6 : 0, () => { const k = compNames[R.int(ci)]; return safe && compUseThis[k] ? `${home}.${pk(home)}` : `${k}()`; }],
      ])();
    };
    const expr = R.w([
      [4, () => `[${atom()}, ${atom()}]`],
      [3, () => `"${c}:" + ${atom()}`],
      [3, () => `${atom()} ? ${atom()} : ${atom()}`],
      [2, () => `${atom()}`],
      [1, () => `[${atom()}, ${atom()}, ${atom()}].join("|")`],
    ])();
    const pre = [];
    if (!safe && R.chance(0.12)) pre.push({ k: "if", cond: R.chance(0.5) ? `n === ${R.range(1, 3)}` : `${home}.${pk(home)} === ${prim()}`, then: [`throw new Error("${c}")`], else: [] });
    if (!safe && R.chance(0.04)) pre.push(`${home}.d = ${prim()}`);
    let setter = null;
    if (R.chance(0.3)) {
      const k = pk(home);
      setter = R.w([[5, () => [`this.${k} = v`]], [2, () => [`${home}.${k} = v`, `this.${pk(home)} = ${prim()}`]], [1, () => [`log(() => v)`]], [0.7, () => [`throw new Error("${c}.set")`]]])();
    }
    P.comps.push({ name: c, useThis, pre, expr, setter });
  });

  // ---- element classes -------------------------------------------------------
  const elemNames = [];
  if (useElem) {
    const n = R.w([[3, 1], [1, 2]]);
    for (let i = 1; i <= n; i++) {
      const stores = R.w([[4, () => [anyStore()]], [2, () => SN.slice()], [3, () => null]])();
      const home = stores ? stores[0] : anyStore();
      const stmts = [];
      const m = R.range(1, 3);
      for (let j = 0; j < m; j++) {
        const s = R.chance(0.8) ? home : otherStore(home);
        stmts.push(R.w([[8, () => `log(() => ${readExpr(s)})`], [2, () => ({ k: "if", cond: condExpr(s), then: [`log(() => ${readExpr(s)})`], else: [`log(() => ${readExpr(otherStore(s))})`] })], [0.5, () => writeStmt(s, true)], [0.3, () => `throw new Error("E${i}")`]])());
      }
      P.elems.push({ name: "E" + i, inst: "e" + i, stores, stmts, view: gopts.dev ? viewExpr(home) : "", after: gopts.dev && R.chance(0.4) ? R.pick([`log(() => ${readExpr(home)})`, writeStmt(home, true), `throw new Error("after")`]) : "" });
      elemNames.push("e" + i);
    }
  }

  // ---- main statement list ---------------------------------------------------
  const nMain = is("tiny") ? R.range(2, 7) : R.w([[3, () => R.range(4, 12)], [4, () => R.range(10, 24)], [1.5, () => R.range(24, 40)]])();
  const pendingSubs = subPlan.slice();
  const pendingHist = histPlan.slice();
  const pendingElem = P.elems.map((e) => e.inst);
  const liveElems = [];
  const subStmt = (sp) => (sp.how === "onUpdate" ? `${sp.u} = onUpdate(${sp.store}, ${sp.fn})` : `${sp.u} = ${sp.store}.subscribe(${sp.fn}${sp.how === "skip" ? ", { skipInitialCall: true }" : ""})`);
  const batchBody = (s, depth) => {
    const body = [];
    const n = R.range(1, 4);
    for (let i = 0; i < n; i++) {
      const t = R.chance(0.8) ? s : otherStore(s);
      body.push(
        R.w([
          [10, () => writeStmt(t, false)],
          [3, () => `log(() => ${readExpr(t)})`],
          [depth < 2 ? 2 : 0, () => ({ k: "batch", store: R.chance(0.6) ? s : otherStore(s), body: batchBody(t, depth + 1) })],
          [1, () => `throw new Error("batch")`],
          [pendingSubs.length ? 1 : 0.3, () => (pendingSubs.length ? subStmt(pendingSubs.shift()) : `${R.pick(subPlan).u}?.()`)],
          [0.5, () => `log(() => isBatchActive())`],
          [depth < 2 ? 0.9 : 0, () => ({ k: "try", body: [{ k: "batch", store: R.chance(0.7) ? s : otherStore(s), body: batchBody(t, depth + 1) }] })],
          [0.25, () => `beginBatch(${t})`],
          [0.3, () => `commitBatch()`],
          [histNames.length ? 0.6 : 0, () => `${R.pick(histNames)}?.${R.pick(UNDO)}()`],
        ])()
      );
    }
    return body;
  };
  for (let i = 0; i < nMain; i++) {
    const early = i < nMain * 0.35;
    const s = anyStore();
    const stmt = R.w([
      [pendingSubs.length ? (early ? 14 : 4) : 0, () => subStmt(pendingSubs.shift())],
      [pendingHist.length ? (early ? 8 : 3) : 0, () => { const h = pendingHist.shift(); return `${h.h} = history(${h.store}${h.opts})`; }],
      [pendingElem.length ? (early ? 8 : 3) : 0, () => { const e = pendingElem.shift(); liveElems.push(e); const cls = P.elems.find((x) => x.inst === e).name; return `${e} = new ${cls}(); ${e}.connectedCallback()`; }],
      [is("reentrant") ? 12 : 16, () => writeStmt(s, false)],
      [5, () => `log(() => ${readExpr(s)})`],
      [1.2, () => `${R.pick(subPlan).u}?.()`],
      [0.8, () => { const sp = R.pick(subPlan); return subStmt({ ...sp, store: R.chance(0.7) ? sp.store : anyStore() }); }],
      [useBatch ? (is("batch") ? 12 : 4) : 0, () => ({ k: "batch", store: s, body: batchBody(s, 0), ret: R.chance(0.15) })],
      [useBatch ? 0.8 : 0, () => ({ k: "try", body: [{ k: "batch", store: s, body: batchBody(s, 0) }, writeStmt(s, false)] })],
      [useBatch ? 1 : 0, () => `beginBatch(${s})`],
      [useBatch ? 1.2 : 0, () => `commitBatch()`],
      [histNames.length ? (is("history") ? 9 : 4) : 0, () => { const h = R.pick(histNames); return R.w([[5, `${h}?.${R.pick(UNDO)}()`], [3, `${h}?.${R.pick(REDO)}()`], [2, `${h}?.travelTo(${R.int(4)})`], [2, `log(() => [${h}?.getCurrentIndex(), ${h}?.${R.pick(CAN_UNDO)}, ${h}?.${R.pick(CAN_REDO)}])`], [2, `log(() => ${h}?.getEntries().map((e) => [e.state, e.diff]))`], [0.5, `${h}?.clear()`], [0.4, `${h}?.destroy()`]]); }],
      [liveElems.length ? (is("element") ? 8 : 3) : 0, () => { const e = R.pick(liveElems); return R.w([[6, `tick()`], [1, `${e}.update()`], [1, `${e}.disconnectedCallback()`], [1, `${e}.connectedCallback()`]]); }],
    ])();
    P.main.push(stmt);
  }
  // leftovers planned but not yet placed: append so plans are always exercised
  for (const sp of pendingSubs) if (R.chance(0.7)) P.main.splice(R.int(P.main.length + 1), 0, subStmt(sp));

  // ---- epilogue: dump state, then probe every key so latent differences
  // (stale deps, leaked tombstones, stuck batch depth...) become visible.
  const E = P.epi;
  const full = !is("tiny") || R.chance(0.5);
  E.push(`tick()`);
  for (const s of SN) {
    E.push(`log(() => [Object.keys(${s}), ${s}.getState(), json(${s})])`);
  }
  for (const s of SN) {
    let pi = 0;
    const pv = () => `"p${++pi}"`;
    const M = model[s];
    const has = (k) => P.stores.find((x) => x.name === s).entries.some((e) => e.key === k);
    if (full) {
      if (has("o") || R.chance(0.3)) E.push(`${s}.o.x = ${pv()}`, `${s}.o.z.k = ${pv()}`, `${s}.o.y = ${pv()}`);
      if (has("p") || R.chance(0.3)) E.push(`${s}.p.x = ${pv()}`);
      if (has("l") || R.chance(0.3)) E.push(`${s}.l.push(${pv()})`, `${s}.l[0] = ${pv()}`);
      if (has("m") || R.chance(0.3)) E.push(`${s}.m[0].v = ${pv()}`);
    }
    E.push(`${s}.a = ${pv()}`, `${s}.b = ${pv()}`);
    if (full) {
      E.push(`${s}.c = ${pv()}`, `${s}.n = 100`, `${s}.d = ${pv()}`);
      E.push(dense ? `${s}.o = { x: ${pv()}, y: 1, z: { k: 1 }, q: [] }` : `${s}.o = { x: ${pv()} }`, `${s}.l = [${pv()}]`);
      E.push(`log(() => ${s}.setState({ a: ${pv()}, b: ${pv()} }))`);
      if (useBatch || R.chance(0.3)) E.push({ k: "batch", store: s, body: [`${s}.a = ${pv()}`, `${s}.c = ${pv()}`] });
      if (!dense) E.push(`delete ${s}.a`, `${s}.a = ${pv()}`);
      if (!dense) E.push(`delete ${s}.b`, `${s}.b = undefined`);
    }
    void M;
  }
  if (useElem) for (let i = E.length - 1; i > 0; i--) if (E[i] !== "tick()" && !/^log\(/.test(E[i])) E.splice(i + 1, 0, "tick()");
  E.push(`tick()`);
  for (const s of SN) E.push(`log(() => [Reflect.ownKeys(${s}), JSON.stringify(${s}), json(${s}) === json(${s})])`);
  for (const h of histNames) E.push(`log(() => [${h}?.getCurrentIndex(), ${h}?.getEntries().map((e) => e.state)])`);
  E.push(`log(() => isBatchActive())`);
  if (dense) P.dense = true;
  if (safe) {
    P.oracle = safe;
    P.watch = P.stores.map((st) => ({ store: st.name, keys: st.entries.map((e) => e.key).filter(() => R.chance(0.7)) }));
  }
  return P;
}

// ---------------------------------------------------------------------------
// Emit program source.
// ---------------------------------------------------------------------------
function emitStmts(list, ind) {
  let out = "";
  for (const s of list) {
    if (typeof s === "string") out += `${ind}${s};\n`;
    else if (s.k === "if") {
      out += `${ind}if (${s.cond}) {\n${emitStmts(s.then, ind + "  ")}${ind}}`;
      if (s.else && s.else.length) out += ` else {\n${emitStmts(s.else, ind + "  ")}${ind}}`;
      out += "\n";
    } else if (s.k === "try") {
      out += `${ind}try {\n${emitStmts(s.body, ind + "  ")}${ind}} catch (e) {\n${ind}  log(() => "caught " + e.message);\n${ind}}\n`;
    } else if (s.k === "batch") {
      if (s.ret) out += `${ind}log(() => batch(${s.store}, () => {\n${emitStmts(s.body, ind + "  ")}${ind}  return "ret";\n${ind}}));\n`;
      else out += `${ind}batch(${s.store}, () => {\n${emitStmts(s.body, ind + "  ")}${ind}});\n`;
    }
  }
  return out;
}
function emitTop(list, ind) {
  let out = "";
  for (const s of list) {
    if (typeof s === "string") {
      const m = /^log\(\(\) => ([\s\S]*)\)$/.exec(s);
      if (m) out += `${ind}show(() => ${m[1]});\n`;
      else if (s === "tick()") out += `${ind}tick();\n`;
      else out += `${ind}step(() => { ${s}; });\n`;
    } else {
      out += `${ind}step(() => {\n${emitStmts([s], ind + "  ")}${ind}});\n`;
    }
  }
  return out;
}
export function emitProgram(P) {
  const ind = "  ";
  const defs = []; // {name, text, deps text}
  for (const sh of P.shared) defs.push({ name: sh.name, text: `${ind}const ${sh.name} = ${sh.code};\n` + (sh.post ? `${ind}${sh.post};\n` : "") });
  for (const c of P.comps) {
    const body = c.pre.length ? `(n) => {\n${emitStmts(c.pre, ind + "    ")}${ind}    return ${c.expr};\n${ind}  }` : `() => ${c.expr}`;
    let text = c.useThis
      ? `${ind}const ${c.name} = computed(function () {\n${ind}  return C("${c.name}", ${body});\n${ind}});\n`
      : `${ind}const ${c.name} = computed(() => C("${c.name}", ${body}));\n`;
    if (c.setter)
      text += `${ind}${c.name}.set = function (v) {\n${ind}  return T("${c.name}.set", [v], () => {\n${emitStmts(c.setter, ind + "    ")}${ind}  });\n${ind}};\n`;
    defs.push({ name: c.name, text });
  }
  for (const s of P.stores) {
    const body = s.entries.map((e) => `${e.key}: ${e.code}`).join(", ");
    defs.push({ name: s.name, text: `${ind}const ${s.name} = name(store(${body ? `{ ${body} }` : "{}"}), "${s.name}");\n` });
  }
  for (const f of P.fns) {
    const st = STYLES[f.style];
    const inner = `T("${f.name}", ${st.args}, (n) => {\n${emitStmts(f.stmts, ind + "  ")}${ind}})`;
    defs.push({ name: f.name, text: st.fn ? `${ind}const ${f.name} = ${st.head} {\n${ind}  return ${inner.replace(/\n/g, "\n  ")};\n${ind}};\n` : `${ind}const ${f.name} = ${st.head} ${inner};\n` });
  }
  for (const e of P.elems) {
    const sdecl = e.stores ? (e.stores.length === 1 ? `this.store = ${e.stores[0]};` : `this.stores = [${e.stores.join(", ")}];`) : "";
    defs.push({
      name: e.name,
      text: `${ind}class ${e.name} extends JodsElement {\n${ind}  constructor() { super(); ${sdecl} }\n${ind}  render() {\n${ind}    T("${e.name}.render", [], (n) => {\n${emitStmts(e.stmts, ind + "      ")}${ind}    });\n${e.view ? `${ind}    return ${e.view};\n` : ""}${ind}  }\n${e.after ? `${ind}  onrender() { T("${e.name}.onrender", [], () => { ${e.after}; }); }\n` : ""}${ind}}\n`,
    });
  }
  let oraclePre = "";
  if (P.oracle) {
    oraclePre += `${ind}oracle.lib({ json, isBatchActive });\n`;
    for (const w of P.watch) oraclePre += `${ind}oracle.watch(${w.store}, "${w.store}", ${JSON.stringify(w.keys)});\n`;
  }
  const mainText = oraclePre + emitTop(P.main, ind) + (P.epi.length ? `${ind}// --- epilogue: dump + probe ---\n` + emitTop(P.epi, ind) : "");
  // reachability: keep only defs referenced (transitively) from the main text
  const keep = new Set();
  const uses = (text, nm) => new RegExp("(^|[^\\w$.])" + nm + "(?![\\w$])").test(text);
  let frontier = mainText;
  for (let changed = true; changed; ) {
    changed = false;
    for (const d of defs)
      if (!keep.has(d.name) && uses(frontier, d.name)) {
        keep.add(d.name);
        frontier += d.text;
        changed = true;
      }
  }
  let body = "";
  for (const d of defs) if (keep.has(d.name)) body += d.text;
  if (P.oracle) for (const c of P.comps) if (keep.has(c.name)) body += `${ind}oracle.fresh(${c.name}, function () { return ${c.expr}; });\n`;
  const lets = [];
  for (const m of frontier.matchAll(/(^|[^\w$.])((?:u|h|e|r)\d+)(?![\w$])/g)) if (!lets.includes(m[2])) lets.push(m[2]);
  lets.sort();
  if (lets.length) body += `${ind}let ${lets.join(", ")};\n`;
  body += mainText;
  const load = ["index.js"];
  if (P.loadAll || /\b(batch|beginBatch|commitBatch)\(/.test(body)) load.push("batch.js");
  if (P.loadAll || /\bhistory\(/.test(body)) load.push("history.js");
  if (P.loadAll || /\bJodsElement\b/.test(body)) load.push("element.js");
  return { body, load };
}
function wrapForVm(body) {
  return `(function (__L) { "use strict";\n  const { ${API_NAMES} } = __L;\n${body}})`;
}
function reproFile(P, body, load, note) {
  return (
    `// jods differential repro (seed ${P.seed}, program ${P.index}, profile ${P.profile})\n` +
    `// Run once per build and diff the output:\n` +
    `//   node ${"<this file>"} <distDir>\n` +
    (note ? note.split("\n").map((l) => "// " + l).join("\n") + "\n" : "") +
    `import { runRepro } from ${JSON.stringify(pathToFileURL(SELF).href)};\n` +
    `await runRepro(process.argv[2], ${JSON.stringify(load)}, ({ ${API_NAMES} }) => {\n${body}});\n`
  );
}

// ---------------------------------------------------------------------------
// Build loading. Fast path: a tiny ESM linker that turns the Rollup chunks of
// a dist into one script (live bindings kept via `with` + getters), so a build
// can be instantiated synchronously in a fresh realm in ~0.5ms.
// Fallback / cross-check: vm.SourceTextModule (needs --experimental-vm-modules).
// ---------------------------------------------------------------------------
function parseBindings(s) {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = x.split(/\s+as\s+/);
      return [m[0], m[1] || m[0]];
    });
}
function transformModule(code) {
  const deps = [], imports = [], exps = [], re = [];
  const body = code
    .replace(/^import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (m, b, s) => { deps.push(s); for (const [e, l] of parseBindings(b)) imports.push([l, s, e]); return ""; })
    .replace(/^import\s*\*\s*as\s+([\w$]+)\s+from\s*["']([^"']+)["'];?/gm, (m, n, s) => { deps.push(s); imports.push([n, s, null]); return ""; })
    .replace(/^import\s+([\w$]+)\s+from\s*["']([^"']+)["'];?/gm, (m, n, s) => { deps.push(s); imports.push([n, s, "default"]); return ""; })
    .replace(/^import\s*["']([^"']+)["'];?/gm, (m, s) => { deps.push(s); return ""; })
    .replace(/^export\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (m, b, s) => { deps.push(s); for (const [e, l] of parseBindings(b)) re.push([l, s, e]); return ""; })
    .replace(/^export\s*\*\s*from\s*["']([^"']+)["'];?/gm, (m, s) => { deps.push(s); re.push([null, s, null]); return ""; })
    .replace(/^export\s*\{([^}]*)\};?/gm, (m, b) => { for (const [l, e] of parseBindings(b)) exps.push([e, l]); return ""; });
  if (/^\s*(import|export)\b/m.test(body) || /\bimport\s*\(|import\.meta|\bawait\b/.test(body)) return null;
  return { deps, imports, exps, re, body };
}
function buildFastScript(dist, entries) {
  const mods = new Map();
  const order = [];
  const visit = (file) => {
    if (mods.has(file)) return true;
    const t = transformModule(fs.readFileSync(file, "utf8"));
    if (!t) return false;
    mods.set(file, t);
    for (const d of t.deps) {
      if (!d.startsWith(".")) return false;
      if (!visit(path.resolve(path.dirname(file), d))) return false;
    }
    order.push(file);
    return true;
  };
  for (const e of entries) if (!visit(path.join(dist, e))) return null;
  const q = JSON.stringify;
  let src = "(function(){ const M=Object.create(null); const def=(o,k,g)=>Object.defineProperty(o,k,{get:g,enumerable:true,configurable:true});\n";
  for (const file of order) {
    const t = mods.get(file);
    const rel = (s) => "M[" + q(path.relative(dist, path.resolve(path.dirname(file), s))) + "]";
    src += `{ const __e=M[${q(path.relative(dist, file))}]=Object.create(null); const __i=Object.create(null);\n`;
    for (const [l, s, e] of t.imports) src += e === null ? `def(__i,${q(l)},()=>${rel(s)});\n` : `def(__i,${q(l)},()=>${rel(s)}[${q(e)}]);\n`;
    for (const [l, s, e] of t.re) src += l === null ? `for(const k of Object.keys(${rel(s)})) if(k!=="default") def(__e,k,()=>${rel(s)}[k]);\n` : `def(__e,${q(l)},()=>${rel(s)}[${q(e)}]);\n`;
    src += `with(__i){ (function(){ "use strict";\n${t.body}\n`;
    for (const [e, l] of t.exps) src += `def(__e,${q(e)},()=>${l});\n`;
    src += `}).call(undefined); } }\n`;
  }
  src += "return M; })";
  return new vm.Script(src, { filename: path.join(dist, "<linked:" + entries.join("+") + ">") });
}

const HARNESS_SCRIPT = new vm.Script("(" + makeHarness.toString() + ")", { filename: "harness.js" });
const RUN_SCRIPT = new vm.Script("globalThis.__run()", { filename: "run.js" });

class Build {
  constructor(dist, loader) {
    this.dist = path.resolve(dist);
    this.loader = loader || "fast";
    this.has = {};
    for (const e of ENTRIES) this.has[e] = fs.existsSync(path.join(this.dist, e));
    if (!this.has["index.js"]) throw new Error(`no index.js in ${this.dist}`);
    this.scripts = new Map();
    this.esmCache = new Map();
    if (this.loader === "fast" && !buildFastScript(this.dist, ENTRIES.filter((e) => this.has[e]))) this.loader = "esm";
    if (this.loader === "esm" && !vm.SourceTextModule) throw new Error("NEED_VM_MODULES");
  }
  // Returns the module namespaces for `entries` inside realm `ctx`.
  instantiate(ctx, entries) {
    const key = entries.join("+");
    if (this.loader === "fast") {
      let sc = this.scripts.get(key);
      if (!sc) this.scripts.set(key, (sc = buildFastScript(this.dist, entries)));
      return sc.runInContext(ctx, { timeout: 2000 })();
    }
    return this.instantiateEsm(ctx, entries);
  }
  async instantiateEsm(ctx, entries) {
    const mods = new Map();
    const get = (file) => {
      let m = mods.get(file);
      if (m) return m;
      let e = this.esmCache.get(file);
      if (!e) this.esmCache.set(file, (e = { code: fs.readFileSync(file, "utf8") }));
      m = new vm.SourceTextModule(e.code, { context: ctx, identifier: file, cachedData: e.cached });
      if (!e.cached) e.cached = m.createCachedData();
      mods.set(file, m);
      return m;
    };
    const out = Object.create(null);
    for (const en of entries) {
      const m = get(path.join(this.dist, en));
      await m.link((spec, ref) => get(path.resolve(path.dirname(ref.identifier), spec)));
      await m.evaluate({ timeout: 2000 });
      out[en] = m.namespace;
    }
    return out;
  }
}

// A build that has only one of the two names gets the other one, so that it can
// be compared with a build that has both.
function bothNames(history) {
  return history && ((...args) => {
    const h = history(...args);
    const proto = h && Object.getPrototypeOf(h);
    for (const [a, b] of proto ? [UNDO, REDO, CAN_UNDO, CAN_REDO] : [])
      for (const [have, need] of [[a, b], [b, a]])
        if (have in proto && !(need in proto)) Object.defineProperty(proto, need, Object.getOwnPropertyDescriptor(proto, have));
    return h;
  });
}

function libFrom(M, api) {
  const idx = M["index.js"] || {};
  const b = M["batch.js"] || {};
  const h = M["history.js"] || {};
  const el = M["element.js"] || {};
  return {
    store: idx.store, json: idx.json, computed: idx.computed, onUpdate: idx.onUpdate,
    isBatchActive: b.isBatchActive, isComputed: idx.isComputed, diff: idx.diff,
    batch: b.batch, beginBatch: b.beginBatch, commitBatch: b.commitBatch,
    history: bothNames(h.history), JodsElement: el.JodsElement,
    ...api,
  };
}

// Run one compiled program against one build in a fresh realm. Returns trace.
function runInRealm(build, progScript, load, opts) {
  const ctx = vm.createContext(Object.create(null), { name: "jods-fuzz" });
  const H = HARNESS_SCRIPT.runInContext(ctx)(opts.harness || {});
  const g = vm.runInContext("globalThis", ctx);
  g.HTMLElement = H.HTMLElementStub;
  g.queueMicrotask = H.queueMicrotask;
  g.console = H.consoleStub;
  const finishWith = (M) => {
    let fatal = null;
    try {
      const fn = progScript.runInContext(ctx);
      const L = libFrom(M, H.api);
      g.__run = () => fn(L);
      RUN_SCRIPT.runInContext(ctx, { timeout: opts.timeout || 1500 });
    } catch (e) {
      fatal = e && e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT" ? "TIMEOUT" : "FATAL " + H.err(e);
    }
    const r = H.finish();
    const trace = r.trace.slice();
    if (fatal) trace.push(fatal);
    return { trace, timeout: fatal === "TIMEOUT", overflow: r.overflow, dead: r.dead, ctx };
  };
  let M;
  try {
    M = build.instantiate(ctx, load.filter((e) => build.has[e]));
  } catch (e) {
    return { trace: ["LOAD FAILED " + String(e && e.message)], ctx };
  }
  if (M && typeof M.then === "function") return M.then(finishWith, (e) => ({ trace: ["LOAD FAILED " + String(e && e.message)], ctx }));
  return finishWith(M);
}

function looseFilter(trace) {
  return trace.filter((l) => !/^\s*(c\d+ compute#\d+|=> )/.test(l)).map((l) => l.replace(/P?#\d+F?/g, "#").replace(/<(fn|computed)#\d+>/g, "<$1>"));
}
function firstDiff(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return a.length === b.length ? -1 : n;
}

// ---------------------------------------------------------------------------
// Differential check of one program.
// ---------------------------------------------------------------------------
class Differ {
  constructor(oldB, newB, opts) {
    this.oldB = oldB;
    this.newB = newB;
    this.opts = opts;
    this.runs = 0;
  }
  // -> { equal, skip, a, b, at }
  async check(P) {
    const { body, load } = emitProgram(P);
    let script;
    try {
      script = new vm.Script(wrapForVm(body), { filename: `program-${P.index}.js` });
    } catch (e) {
      return { equal: true, skip: "syntax: " + e.message, body };
    }
    this.runs++;
    let ra = runInRealm(this.oldB, script, load, this.opts);
    if (ra.then) ra = await ra;
    if (this.opts.oracle) {
      const a = ra.trace;
      if (/^LOAD FAILED/.test(a[0])) throw new Error(a[0]);
      const at = a.findIndex((l) => /^\s*ORACLE /.test(l));
      if (at < 0 || ra.timeout) return { equal: true, body };
      const kind = /ORACLE ([\w-]+)/.exec(a[at])[1];
      if (this.opts.oracleKind && !new RegExp(this.opts.oracleKind).test(kind)) return { equal: true, body };
      return { equal: false, a, b: a.filter((l, i) => i !== at), at, body, load, script, kind };
    }
    let rb = runInRealm(this.newB, script, load, this.opts);
    if (rb.then) rb = await rb;
    // Two builds that both fail to load would look the same
    if (/^LOAD FAILED/.test(ra.trace[0]) && /^LOAD FAILED/.test(rb.trace[0])) throw new Error("neither build loads: " + ra.trace[0]);
    let a = ra.trace, b = rb.trace;
    if (this.opts.loose) (a = looseFilter(a)), (b = looseFilter(b));
    if ((ra.timeout && rb.timeout) || (ra.overflow && rb.overflow)) return { equal: true, skip: ra.timeout ? "timeout" : "overflow", body };
    const at = firstDiff(a, b);
    return { equal: at < 0, a, b, at, body, load, script, timeout: ra.timeout || rb.timeout };
  }
  // Is the old build deterministic on this program? (guards false positives)
  async stable(P) {
    if (this.opts.oracle) return true;
    const { body, load } = emitProgram(P);
    const script = new vm.Script(wrapForVm(body));
    let r1 = runInRealm(this.oldB, script, load, this.opts);
    if (r1.then) r1 = await r1;
    let r2 = runInRealm(this.oldB, script, load, this.opts);
    if (r2.then) r2 = await r2;
    let r3 = runInRealm(this.newB, script, load, this.opts);
    if (r3.then) r3 = await r3;
    let r4 = runInRealm(this.newB, script, load, this.opts);
    if (r4.then) r4 = await r4;
    return firstDiff(r1.trace, r2.trace) < 0 && firstDiff(r3.trace, r4.trace) < 0;
  }
}

// ---------------------------------------------------------------------------
// Shrinker: generic list reduction over the program tree + a few rewrites.
// ---------------------------------------------------------------------------
function collectLists(P) {
  const lists = [];
  const walk = (list) => {
    lists.push(list);
    for (const s of list)
      if (s && typeof s === "object") {
        if (s.k === "if") walk(s.then), walk(s.else);
        else if (s.k === "batch" || s.k === "try") walk(s.body);
      }
  };
  walk(P.epi);
  walk(P.main);
  for (const f of P.fns) walk(f.stmts);
  for (const c of P.comps) { walk(c.pre); if (c.setter) walk(c.setter); }
  for (const e of P.elems) walk(e.stmts);
  if (!P.dense) for (const s of P.stores) lists.push(s.entries);
  if (P.watch) { lists.push(P.watch); for (const w of P.watch) lists.push(w.keys); }
  return lists;
}
async function shrink(P0, differ, budgetMs, onProgress) {
  let P = structuredClone(P0);
  const t0 = Date.now();
  let tests = 0;
  const kind0 = (await differ.check(P)).kind;
  const still = async (Q) => {
    tests++;
    const r = await differ.check(Q);
    return !r.equal && !r.skip && r.kind === kind0;
  };
  const timeUp = () => Date.now() - t0 > budgetMs;
  let progress = true;
  while (progress && !timeUp()) {
    progress = false;
    // 1. chunked removal on every list
    const nLists = collectLists(P).length;
    for (let li = 0; li < nLists && !timeUp(); li++) {
      const l0 = collectLists(P)[li];
      if (!l0) break;
      let size = Math.max(1, l0.length >> 1);
      for (;;) {
        let i = 0;
        for (;;) {
          const cur = collectLists(P)[li];
          if (!cur || i >= cur.length) break;
          const Q = structuredClone(P);
          const ql = collectLists(Q)[li];
          ql.splice(i, size);
          if (await still(Q)) {
            P = Q;
            progress = true;
          } else i += size;
          if (timeUp()) break;
        }
        if (size === 1 || timeUp()) break;
        size = size >> 1;
      }
    }
    // 2. structural rewrites: unwrap if / batch, drop setters, simplify styles
    const tryRewrite = async (mut) => {
      const Q = structuredClone(P);
      if (mut(Q) === false) return false;
      if (await still(Q)) {
        P = Q;
        progress = true;
        return true;
      }
      return false;
    };
    const nL = collectLists(P).length;
    for (let li = 0; li < nL && !timeUp(); li++) {
      for (let i = 0; i < (collectLists(P)[li] || []).length && !timeUp(); i++) {
        const s = collectLists(P)[li][i];
        if (!s || typeof s !== "object" || !s.k) continue;
        if (s.k === "if") {
          (await tryRewrite((Q) => { const l = collectLists(Q)[li]; l.splice(i, 1, ...l[i].then); })) ||
            (await tryRewrite((Q) => { const l = collectLists(Q)[li]; l.splice(i, 1, ...l[i].else); }));
        } else if (s.k === "batch" || s.k === "try") {
          await tryRewrite((Q) => { const l = collectLists(Q)[li]; l.splice(i, 1, ...l[i].body); });
        }
      }
    }
    for (let ci = 0; ci < P.comps.length && !timeUp(); ci++) {
      if (P.comps[ci].setter) await tryRewrite((Q) => { Q.comps[ci].setter = null; });
      if (P.comps[ci].useThis) await tryRewrite((Q) => { Q.comps[ci].useThis = false; Q.comps[ci].expr = Q.comps[ci].expr.replace(/\bthis\b/g, "A"); });
    }
    for (let fi = 0; fi < P.fns.length && !timeUp(); fi++) {
      if (!["z", "sp"].includes(P.fns[fi].style)) {
        (await tryRewrite((Q) => { if (/\b(state|prev|args|arguments)\b/.test(JSON.stringify(Q.fns[fi].stmts))) return false; Q.fns[fi].style = "z"; })) ||
          (await tryRewrite((Q) => { if (/\b(args|arguments)\b/.test(JSON.stringify(Q.fns[fi].stmts))) return false; Q.fns[fi].style = "sp"; }));
      }
    }
    if (P.loadAll) await tryRewrite((Q) => { Q.loadAll = false; });
    if (onProgress) onProgress(tests);
  }
  return { P, tests, ms: Date.now() - t0 };
}

// ---------------------------------------------------------------------------
// Standalone repro runner (real ESM imports, real process). Used by the repro
// files this tool writes:  node repro.mjs <distDir>
// ---------------------------------------------------------------------------
export async function runRepro(dist, load, program) {
  if (!dist) {
    console.error("usage: node <repro file> <distDir>");
    process.exit(2);
  }
  const out = (s) => process.stdout.write(s + "\n");
  const H = makeHarness({});
  globalThis.HTMLElement = H.HTMLElementStub;
  globalThis.queueMicrotask = H.queueMicrotask;
  for (const m of Object.keys(H.consoleStub)) console[m] = H.consoleStub[m];
  const M = {};
  for (const e of load) {
    const f = path.join(path.resolve(dist), e);
    if (fs.existsSync(f)) M[e] = await import(pathToFileURL(f).href);
  }
  let fatal = null;
  try {
    program(libFrom(M, H.api));
  } catch (e) {
    fatal = "FATAL " + H.err(e);
  }
  const r = H.finish();
  for (const l of r.trace) out(l);
  if (fatal) out(fatal);
}

// ---------------------------------------------------------------------------
// Isolation self-check: the two builds must never observe each other's
// globalThis-registered state, and neither may leak into the host realm.
// ---------------------------------------------------------------------------
async function isolationCheck(oldB, newB) {
  const probe = async (build) => {
    const ctx = vm.createContext(Object.create(null));
    let M = build.instantiate(ctx, ENTRIES.filter((e) => build.has[e]).filter((e) => e !== "element.js"));
    if (M.then) M = await M;
    return { ctx, M, g: vm.runInContext("globalThis", ctx) };
  };
  const a = await probe(oldB);
  const b = await probe(newB);
  const c = await probe(oldB);
  const problems = [];
  const syms = (g) => Object.getOwnPropertySymbols(g).filter((s) => /^jods\./.test(Symbol.keyFor(s) || ""));
  const hostLeak = syms(globalThis);
  if (hostLeak.length) problems.push("host realm has jods globals: " + hostLeak.map(String).join(","));
  for (const s of syms(a.g)) {
    if (b.g[s] !== undefined && a.g[s] === b.g[s]) problems.push("old/new realms share " + String(s));
    if (c.g[s] !== undefined && a.g[s] === c.g[s]) problems.push("two realms of the same build share " + String(s));
  }
  // functional check: leave a batch open in realm a; realms b and c must not see it
  if (a.M["batch.js"] && b.M["batch.js"]) {
    const sa = a.M["index.js"].store(vm.runInContext("({x:1})", a.ctx));
    a.M["batch.js"].beginBatch(sa);
    if (!a.M["batch.js"].isBatchActive()) problems.push("beginBatch did not open a batch (probe broken)");
    for (const r of [b, c]) {
      if (r.M["batch.js"].isBatchActive()) problems.push("open batch leaked across realms");
      const s2 = r.M["index.js"].store(vm.runInContext("({x:1})", r.ctx));
      let n = 0;
      s2.subscribe(vm.runInContext("(f)=>()=>f()", r.ctx)(() => n++), { skipInitialCall: true });
      s2.x = 2;
      if (n !== 1) problems.push("notification deferred by another realm's batch");
    }
  }
  return { problems, globals: syms(a.g).map((s) => Symbol.keyFor(s)) };
}

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------
async function workerMain() {
  const o = workerData;
  const oldB = new Build(o.oldDist, (o.loader || "").split(",")[0]);
  const newB = new Build(o.newDist, (o.loader || "").split(",").pop());
  const opts = { loose: o.loose, timeout: 1500, oracle: o.oracle, oracleKind: o.oracleKind };
  const differ = new Differ(oldB, newB, opts);
  const deadline = o.deadline;
  let n = 0, skipped = 0, flaky = 0, found = 0;
  let lastReport = Date.now();
  const profCount = {};
  for (let i = o.offset; ; i += o.stride) {
    if (Date.now() > deadline) break;
    if (o.max && i >= o.max) break;
    if (o.replay != null && i !== o.replay) {
      if (i > o.replay) break;
      continue;
    }
    const P = genProgram(o.seed, i, o.profile, { oracle: o.oracle, dense: o.dense, dev: o.dev });
    profCount[P.profile] = (profCount[P.profile] || 0) + 1;
    const r = await differ.check(P);
    n++;
    if (r.skip) skipped++;
    if (o.replay != null && o.show) parentPort.postMessage({ type: "show", body: r.body, a: r.a, b: r.b, skip: r.skip });
    if (!r.equal) {
      if (!(await differ.stable(P))) {
        flaky++;
        parentPort.postMessage({ type: "flaky", index: i });
        continue;
      }
      found++;
      parentPort.postMessage({ type: "found-raw", index: i, profile: P.profile, lines: r.body.split("\n").length, n, elapsed: Date.now() - o.t0 });
      let Q = P, sh = null;
      if (!o.noShrink) {
        sh = await shrink(P, differ, o.shrinkMs || 20000);
        Q = sh.P;
      }
      const fin = await differ.check(Q);
      parentPort.postMessage({ type: "found", index: i, profile: P.profile, P: Q, body: fin.body, load: fin.load, a: fin.a, b: fin.b, at: fin.at, shrink: sh && { tests: sh.tests, ms: sh.ms }, n, elapsed: Date.now() - o.t0 });
      if (!o.keepGoing || found >= (o.limit || 5)) break;
    }
    if (Date.now() - lastReport > 500) {
      lastReport = Date.now();
      parentPort.postMessage({ type: "progress", n, skipped, flaky, profCount });
    }
  }
  parentPort.postMessage({ type: "progress", n, skipped, flaky, profCount });
  parentPort.postMessage({ type: "done" });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const pos = [];
  const o = { jobs: 2 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--jobs") o.jobs = +argv[++i];
    else if (a === "--replay") o.replay = +argv[++i];
    else if (a === "--show") o.show = true;
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--loader") o.loader = argv[++i];
    else if (a === "--no-shrink") o.noShrink = true;
    else if (a === "--profile") o.profile = argv[++i];
    else if (a === "--max") o.max = +argv[++i];
    else if (a === "--keep-going") o.keepGoing = true;
    else if (a === "--loose") o.loose = true;
    else if (a === "--oracle") (o.oracle = argv[i + 1] === "2" ? +argv[++i] : 1), (o.keepGoing = true);
    else if (a === "--kind") o.oracleKind = argv[++i];
    else if (a === "--dense") o.dense = true;
    else if (a === "--dev") o.dev = true;
    else if (a === "--limit") o.limit = +argv[++i];
    else if (a === "--quiet") o.quiet = true;
    else if (a === "--shrink-ms") o.shrinkMs = +argv[++i];
    else if (a.startsWith("--")) throw new Error("unknown option " + a);
    else pos.push(a);
  }
  o.oldDist = pos[0];
  // --oracle runs one build: a second path is optional, and not used
  const one = o.oracle && (pos.length < 2 || !fs.existsSync(pos[1]));
  o.newDist = one ? pos[0] : pos[1];
  const [seconds = 60, seed = Math.random() * 0xffffffff] = pos.slice(one ? 1 : 2);
  o.seconds = +seconds;
  if (!(o.seconds > 0)) throw new Error(`seconds must be a number above 0, not "${seconds}"`);
  if (!(+seed >= 0)) throw new Error(`seed must be a number, not "${seed}"`);
  o.seed = +seed >>> 0;
  return o;
}

// The options that decide which program an index stands for
const replayOptions = (o) =>
  (o.profile ? ` --profile ${o.profile}` : "") + (o.oracle ? ` --oracle ${o.oracle === 2 ? 2 : ""}`.trimEnd() : "") + (o.dense ? " --dense" : "") + (o.dev ? " --dev" : "") + (o.loose ? " --loose" : "");

function diffContext(a, b, at, ctxLines = 14) {
  const from = Math.max(0, at - ctxLines);
  let out = "";
  for (let i = from; i < at; i++) out += "    " + a[i] + "\n";
  const tail = (t, label) => {
    let s = "";
    for (let i = at; i < Math.min(t.length, at + 6); i++) s += `  ${label} ` + t[i] + "\n";
    if (at >= t.length) s += `  ${label} <trace ends>\n`;
    return s;
  };
  out += tail(a, "old|") + tail(b, "new|");
  return out;
}

async function main() {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    process.exit(2);
  }
  if (!o.oldDist || !o.newDist) {
    console.error("usage: node fuzz.mjs <oldDist> <newDist> [seconds=60] [seed] (or one build with --oracle) [--jobs 2] [--replay I --show] [--loader esm] [--loose] [--dev] [--profile P] [--keep-going] [--no-shrink] [--out DIR]");
    process.exit(2);
  }
  let oldB, newB;
  try {
    oldB = new Build(o.oldDist, (o.loader || "").split(",")[0]);
    newB = new Build(o.newDist, (o.loader || "").split(",").pop());
  } catch (e) {
    if (e.message === "NEED_VM_MODULES") {
      // re-exec with the flag the ESM loader needs
      const r = spawnSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", SELF, ...process.argv.slice(2)], { stdio: "inherit" });
      process.exit(r.status ?? 2);
    }
    console.error("setup error: " + e.message);
    process.exit(2);
  }
  const say = (s) => process.stdout.write(s + "\n");
  say(`jods differential fuzzer  seed=${o.seed}  jobs=${o.jobs}  budget=${o.seconds}s  loader=${oldB.loader}/${newB.loader}${o.loose ? "  (loose)" : ""}`);
  say(`  old: ${oldB.dist}\n  new: ${newB.dist}`);
  for (const e of ENTRIES) if (!oldB.has[e] || !newB.has[e]) say(`  note: ${e} missing in ${!oldB.has[e] ? "old" : "new"} build - features needing it are compared as load failures/skips`);
  const iso = await isolationCheck(oldB, newB);
  if (iso.problems.length) {
    say("ISOLATION CHECK FAILED:\n  " + iso.problems.join("\n  "));
    process.exit(2);
  }
  say(`  isolation ok: per-realm globals [${iso.globals.join(", ")}] are distinct objects in every realm; host realm clean; an open batch in one realm is invisible to others`);

  const t0 = Date.now();
  const deadline = t0 + o.seconds * 1000;
  const workers = [];
  const stats = [];
  const found = [];
  let flaky = 0;
  let stopping = false;
  let workerFailed = false;
  let winner = null;
  let rawSeen = 0;
  await new Promise((resolve) => {
    let live = 0;
    for (let w = 0; w < o.jobs; w++) {
      live++;
      stats[w] = { n: 0, skipped: 0, flaky: 0, profCount: {} };
      const wk = new Worker(SELF, { workerData: { ...o, offset: w, stride: o.jobs, deadline, t0 }, execArgv: process.execArgv });
      workers.push(wk);
      wk.on("message", (m) => {
        if (m.type === "progress") stats[w] = m;
        else if (m.type === "flaky") flaky++;
        else if (m.type === "show") {
          say("----- program -----\n" + m.body);
          if (m.skip) say("(skipped: " + m.skip + ")");
          else say("----- old trace -----\n" + m.a.join("\n") + (firstDiff(m.a, m.b) < 0 ? "\n(new trace identical)" : "\n----- new trace -----\n" + m.b.join("\n")));
        } else if (m.type === "found-raw") {
          rawSeen++;
          if (!o.keepGoing) {
            // first reporter wins; a simultaneous second reporter is stopped, never the winner
            if (winner && winner !== wk) return;
            winner = wk;
            stopping = true;
            for (const other of workers) if (other !== wk) other.terminate();
          }
          if (!o.quiet) say(`  difference at program ${m.index} (profile ${m.profile}, ${m.lines} lines) after ${(m.elapsed / 1000).toFixed(1)}s - shrinking...`);
        } else if (m.type === "found") {
          found.push(m);
        }
      });
      wk.on("error", (e) => {
        say("worker error: " + (e && e.stack));
        workerFailed = true;
      });
      wk.on("exit", () => {
        if (--live === 0) resolve();
      });
    }
    const timer = setInterval(() => {
      if (o.quiet || stopping) return;
      const n = stats.reduce((s, x) => s + x.n, 0);
      const el = (Date.now() - t0) / 1000;
      say(`  ${el.toFixed(0)}s  ${n} programs  (${(n / el).toFixed(0)}/s)`);
    }, 10000);
    timer.unref();
  });
  const n = stats.reduce((s, x) => s + x.n, 0);
  const skipped = stats.reduce((s, x) => s + x.skipped, 0);
  const el = (Date.now() - t0) / 1000;
  const prof = {};
  for (const s of stats) for (const k in s.profCount) prof[k] = (prof[k] || 0) + s.profCount[k];
  if (rawSeen && !found.length) {
    say("FUZZER ERROR: a difference was seen but its report was lost; rerun with the same seed");
    process.exit(2);
  }
  if (workerFailed && !found.length) {
    say("FUZZER ERROR: a worker crashed (see above); result is not trustworthy");
    process.exit(2);
  }
  if (!found.length) {
    say(`NO DIFFERENCE  ${n} programs in ${el.toFixed(1)}s (${(n / el).toFixed(0)}/s), ${skipped} skipped (both timed out / overflowed), ${flaky} flaky`);
    say(`  profiles: ${Object.entries(prof).map(([k, v]) => k + "=" + v).join(" ")}`);
    if (flaky) {
      say("FUZZER ERROR: some differences did not repeat, so this run proves nothing about them");
      process.exit(2);
    }
    process.exit(0);
  }
  const outDir = path.resolve(o.out || path.join(path.dirname(SELF), "repros"));
  fs.mkdirSync(outDir, { recursive: true });
  found.sort((x, y) => x.elapsed - y.elapsed);
  for (const m of found) {
    say("");
    say(`${o.oracle ? "ORACLE VIOLATION" : "DIFFERENCE FOUND"}  program ${m.index} (seed ${o.seed}, profile ${m.profile}) after ${(m.elapsed / 1000).toFixed(1)}s, ${m.n} programs on that worker` + (m.shrink ? `; shrunk with ${m.shrink.tests} runs in ${(m.shrink.ms / 1000).toFixed(1)}s` : ""));
    say("----- minimal program -----");
    say(m.body.replace(/\n$/, ""));
    say(`----- first difference (trace line ${m.at + 1}) -----`);
    say(diffContext(m.a, m.b, m.at).replace(/\n$/, ""));
    const file = path.join(outDir, `repro-${o.seed}-${m.index}.mjs`);
    fs.writeFileSync(file, reproFile(m.P, m.body, m.load, `first difference at trace line ${m.at + 1}:\n` + diffContext(m.a, m.b, m.at, 4)));
    const ra = spawnSync(process.execPath, [file, oldB.dist], { encoding: "utf8", timeout: 20000 });
    const rb = spawnSync(process.execPath, [file, newB.dist], { encoding: "utf8", timeout: 20000 });
    const confirmed = o.oracle ? /ORACLE /.test(ra.stdout) : ra.stdout !== rb.stdout || ra.status !== rb.status;
    say(`----- repro -----`);
    say(`  ${file}`);
    say(`  node ${file} ${oldB.dist} > old.txt; node ${file} ${newB.dist} > new.txt; diff old.txt new.txt`);
    say(`  confirmed ${o.oracle ? "in a separate node process" : "in two separate node processes"} with real ESM imports: ${confirmed ? "YES" : "NO (difference only shows inside the vm realms - suspect the harness)"}`);
    say(`  replay unshrunk: node ${SELF} ${oldB.dist} ${newB.dist} 5 ${o.seed} --replay ${m.index} --show${replayOptions(o)}`);
  }
  process.exit(1);
}

if (!isMainThread && workerData && workerData.oldDist) {
  workerMain().catch((e) => {
    parentPort.postMessage({ type: "progress", n: 0, skipped: 0, flaky: 0, profCount: {} });
    throw e;
  });
} else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  main();
}
