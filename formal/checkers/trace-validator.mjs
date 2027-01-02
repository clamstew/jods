// Independent Checker #1: TLC Trace Validation against real clamstew/jods JS execution (main @ 795fe5753, jods@7.0.0)
// Ported to 7.0: store.subscribe()/getState() removed in aada4959f; uses onUpdate(), flush() for outside-batch microtasks,
// and Object.getOwnPropertyDescriptor()+isComputed() for side-effect-free computed detection.
// Exits nonzero if any scenario throws, diverges, or differs from expected admitted count.
import { execFileSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { JODS_INDEX_URL, JODS_HISTORY_URL, JODS_BATCH_URL, TLA_DIR, resolveTla2toolsJar, resolveJava, resultsFile } from "./paths.mjs";
const { store, computed, isComputed, onUpdate, flush } = await import(JODS_INDEX_URL());
const { history } = await import(JODS_HISTORY_URL());
const { batch, beginBatch, commitBatch } = await import(JODS_BATCH_URL());
/** Several keys in one step. */
const assign = (s, part) => batch(() => Object.assign(s, part));
/** The state of now. The subscriber that asks does not follow it: the inner one does, and stops. */
const look = (s) => {
  let state;
  onUpdate(s, () => { state = { ...s }; })();
  return state;
};

const JAR = resolveTla2toolsJar();
const JAVA = resolveJava();
// TLC 1.7.4, used by CI, does not support -noGenerateSpecTE.
let supportsNoGenerateSpecTE = true;

function tlaSet(arr) {
  return "{" + arr.map((x) => JSON.stringify(x)).join(", ") + "}";
}
function tlaSeq(arr) {
  return "<<" + arr.map((x) => JSON.stringify(x)).join(", ") + ">>";
}
function tlaValMap(obj) {
  return `[a |-> ${obj.a}, b |-> ${obj.b}]`;
}
function tlaStoreMap(obj) {
  return `[A |-> ${obj.A}, B |-> ${obj.B}]`;
}
function tlaSubMode(sm) {
  return `[s1 |-> ${JSON.stringify(sm.s1)}, s2 |-> ${JSON.stringify(sm.s2)}]`;
}
function tlaLastSeen(ls) {
  return `[s1 |-> ${tlaValMap(ls.s1)}, s2 |-> ${tlaValMap(ls.s2)}]`;
}

// Runs TLC on a trace spec and decides whether the recorded JS trace is admitted.
//
// A trace is admitted only if ALL of the following hold, so a trace can never
// pass vacuously (for example when TraceInit is unsatisfiable and TLC explores
// no states at all, yet still prints "No error has been found"):
//   1. TLC exits normally and prints "Model checking completed. No error has been found."
//   2. TLC computed at least one initial state (initialStates >= 1).
//   3. TLC found at least one distinct state (distinctStates >= 1).
//   4. TLC explored at least one distinct state per trace observation
//      (distinctStates >= traceLength). pc is part of the state and increases by
//      one per TraceStep, so every consumed observation yields a distinct state.
//   5. The final state of the explored graph has pc = Len(Trace), i.e. the whole
//      trace was consumed. This is checked with the invariant TraceComplete
//      (pc = Len(Trace) / ENABLED TraceStep): if the search deadlocks or stops
//      before the end of the trace, some reachable state has pc < Len(Trace)
//      with no successor step, and the invariant fails.
// The trace specs also keep TLC's default deadlock checking enabled.
function parseTlcStats(out) {
  const ini = out.match(/Finished computing initial states: (\d+) distinct states? generated/);
  const gen = out.match(/(\d+) states generated, (\d+) distinct states found/);
  return {
    initialStates: ini ? Number(ini[1]) : 0,
    statesGenerated: gen ? Number(gen[1]) : 0,
    distinctStates: gen ? Number(gen[2]) : 0,
  };
}

function runTlcOnceRaw(traceModule, cfgPath) {
  try {
    const out = execFileSync(
      JAVA,
      [
        "-XX:+UseParallelGC",
        "-cp",
        JAR,
        "tlc2.TLC",
        "-cleanup",
        ...(supportsNoGenerateSpecTE ? ["-noGenerateSpecTE"] : []),
        "-config",
        cfgPath,
        traceModule + ".tla",
      ],
      { cwd: TLA_DIR, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }
    );
    return { out, crashed: false };
  } catch (err) {
    return { out: String(err.stdout || "") + String(err.stderr || ""), crashed: true };
  }
}

function runTlcOnce(traceModule, cfgPath) {
  const result = runTlcOnceRaw(traceModule, cfgPath);
  if (supportsNoGenerateSpecTE && result.out.includes("unrecognized option: -noGenerateSpecTE")) {
    supportsNoGenerateSpecTE = false;
    return runTlcOnceRaw(traceModule, cfgPath);
  }
  return result;
}

function runTlcTrace(traceModule, dataModule, dataContent, cfgExtra = "") {
  const dataPath = path.join(TLA_DIR, dataModule + ".tla");
  const cfgPath = "/tmp/" + traceModule + ".cfg";
  const completeCfgPath = "/tmp/" + traceModule + "_complete.cfg";
  writeFileSync(dataPath, dataContent);
  writeFileSync(cfgPath, "SPECIFICATION TraceSpec\n" + cfgExtra);
  writeFileSync(completeCfgPath, "SPECIFICATION TraceSpec\nINVARIANT TraceComplete\n" + cfgExtra);
  const traceLength = dataContent.split("\n").filter((l) => l.trim().startsWith("[")).length; // one record per observation
  try {
    const main = runTlcOnce(traceModule, cfgPath);
    const stats = parseTlcStats(main.out);
    const completed = main.out.includes("Model checking completed. No error has been found.");
    const comp = runTlcOnce(traceModule, completeCfgPath);
    const compStats = parseTlcStats(comp.out);
    const completeOk =
      comp.out.includes("Model checking completed. No error has been found.") &&
      compStats.initialStates >= 1;
    const reasons = [];
    if (!completed) reasons.push("TLC reported an error or did not complete");
    if (!(stats.initialStates >= 1)) reasons.push("no initial state (TraceInit unsatisfiable: vacuous run)");
    if (!(stats.distinctStates >= 1)) reasons.push("no distinct states generated (vacuous run)");
    if (!(stats.distinctStates >= traceLength))
      reasons.push("only " + stats.distinctStates + " distinct states for " + traceLength + " observations");
    if (!completeOk) reasons.push("trace not fully consumed (pc = Len(Trace) not reached)");
    const ok = reasons.length === 0;
    return {
      ok,
      traceLength,
      initialStates: stats.initialStates,
      statesGenerated: stats.statesGenerated,
      distinctStates: stats.distinctStates,
      reachedEnd: completeOk,
      error: ok ? null : reasons.join("; ") + "\n" + main.out.slice(-2500) + (completeOk ? "" : "\n" + comp.out.slice(-1500)),
    };
  } finally {
    try { unlinkSync(dataPath); } catch {}
    try { unlinkSync(completeCfgPath); } catch {}
  }
}

function runStoreScenario(name, ops) {
  const s = store({ a: 0, b: 0 });
  const unsubs = {};
  const active = new Set();
  const subMode = { s1: "none", s2: "none" };
  const lastSeen = { s1: { a: -2, b: -2 }, s2: { a: -2, b: -2 } };
  let waveNotified = new Set();
  let batchDepth = 0;

  const snap = () => ({
    val: { a: "a" in s ? s.a : -1, b: "b" in s ? s.b : -1 },
    batchDepth,
    active: [...active].sort(),
    subMode: { ...subMode },
    lastWaveNotified: [...waveNotified].sort(),
    lastSeen: { s1: { ...lastSeen.s1 }, s2: { ...lastSeen.s2 } },
  });

  const trace = [snap()];

  for (const op of ops) {
    waveNotified = new Set();
    if (op.type === "sub") {
      const id = op.sub;
      let isInit = true;
      subMode[id] = op.mode;
      const unsub = onUpdate(s, () => {
        // In 7.0, { skipInitialCall: true } was removed (aada4959f); callers skip the initial run manually.
        // Returning early on the initial run reads zero keys -> whole-store tracking, matching StoreCore.tla.
        if (isInit && op.skipInitial) return;
        if (op.mode === "key_a") void s.a;
        else if (op.mode === "cond") {
          const av = s.a;
          if (av === 1) void s.b;
        }
        const st = look(s);
        lastSeen[id] = { a: "a" in st ? st.a : -1, b: "b" in st ? st.b : -1 };
        if (!isInit) waveNotified.add(id);
      });
      isInit = false;
      active.add(id);
      unsubs[id] = unsub;
    } else if (op.type === "unsub") {
      unsubs[op.sub]?.();
      active.delete(op.sub);
      subMode[op.sub] = "none";
      delete unsubs[op.sub];
    } else if (op.type === "set") {
      s[op.key] = op.val;
      if (batchDepth === 0) flush();
    } else if (op.type === "setState") {
      assign(s, { [op.key]: op.val });
    } else if (op.type === "delete") {
      delete s[op.key];
      if (batchDepth === 0) flush();
    } else if (op.type === "beginBatch") {
      beginBatch();
      batchDepth++;
    } else if (op.type === "commitBatch") {
      commitBatch();
      batchDepth = Math.max(0, batchDepth - 1);
    }
    trace.push(snap());
  }

  const records = trace.map(
    (t) =>
      `[val |-> ${tlaValMap(t.val)}, batchDepth |-> ${t.batchDepth}, active |-> ${tlaSet(t.active)}, subMode |-> ${tlaSubMode(t.subMode)}, lastWaveNotified |-> ${tlaSet(t.lastWaveNotified)}, lastSeen |-> ${tlaLastSeen(t.lastSeen)}]`
  );
  const dataTla = `---- MODULE StoreCoreTraceData ----\nEXTENDS Integers\nTrace == <<\n  ${records.join(",\n  ")}\n>>\n====\n`;
  const res = runTlcTrace("StoreCoreTrace", "StoreCoreTraceData", dataTla);
  return { model: "StoreCore", name, steps: trace.length - 1, ...res };
}

function runComputedScenario(name, ops) {
  const s = store({ x: 0 });
  s.c1 = computed(() => s.x + 1);
  s.c2 = computed(() => s.c1 * 2);
  let inBatch = false;
  let lastReadC1 = -1;
  let lastReadC2 = -1;

  const snap = () => ({ x: s.x, inBatch, lastReadC1, lastReadC2 });
  const trace = [snap()];

  for (const op of ops) {
    if (op.type === "readC1") lastReadC1 = s.c1;
    else if (op.type === "readC2") lastReadC2 = s.c2;
    else if (op.type === "writeX") s.x = op.val;
    else if (op.type === "beginBatch") { beginBatch(); inBatch = true; }
    else if (op.type === "commitBatch") { commitBatch(); inBatch = false; }
    trace.push(snap());
  }

  const records = trace.map(
    (t) =>
      `[x |-> ${t.x}, inBatch |-> ${t.inBatch ? "TRUE" : "FALSE"}, lastReadC1 |-> ${t.lastReadC1}, lastReadC2 |-> ${t.lastReadC2}]`
  );
  const dataTla = `---- MODULE ComputedCoreTraceData ----\nEXTENDS Integers\nTrace == <<\n  ${records.join(",\n  ")}\n>>\n====\n`;
  const res = runTlcTrace("ComputedCoreTrace", "ComputedCoreTraceData", dataTla);
  return { model: "ComputedCore", name, steps: trace.length - 1, ...res };
}

function runMultiStoreScenario(name, ops) {
  const stores = { A: store({ v: 0 }), B: store({ v: 0 }) };
  const lastSeen = { A: 0, B: 0 };
  onUpdate(stores.A, () => { lastSeen.A = stores.A.v; });
  onUpdate(stores.B, () => { lastSeen.B = stores.B.v; });
  const stack = [];

  const snap = () => ({
    val: { A: stores.A.v, B: stores.B.v },
    lastSeen: { ...lastSeen },
    batchStack: [...stack],
  });
  const trace = [snap()];

  for (const op of ops) {
    if (op.type === "startBatch") {
      beginBatch();
      stack.push(op.store);
    } else if (op.type === "endBatch") {
      const top = stack.pop();
      commitBatch();
    } else if (op.type === "write") {
      stores[op.store].v = op.val;
      if (stack.length === 0) flush();
    } else if (op.type === "throwOuterBatch") {
      // Runs batch(() => { beginBatch(); inner.v = op.val; throw err; })
      // and records each atomic transition matching MultiStoreBatch.tla:
      // StartBatch(outer), StartBatch(inner), WriteStore(inner, val), ThrowOuterBatch(outer).
      const savedLen = stack.length;
      try {
        batch(() => {
          stack.push(op.store);
          trace.push(snap());
          beginBatch();
          stack.push(op.inner);
          trace.push(snap());
          stores[op.inner].v = op.val;
          trace.push(snap());
          throw new Error("boom");
        });
      } catch {
        // PR #559 (jods@5.0.2): throwing batch(outer) unwinds every frame opened at or above savedLen
        stack.length = savedLen;
      }
      trace.push(snap());
      continue;
    }
    trace.push(snap());
  }

  while (stack.length > 0) {
    stack.pop();
    commitBatch();
  }
  const records = trace.map(
    (t) =>
      `[val |-> ${tlaStoreMap(t.val)}, lastSeen |-> ${tlaStoreMap(t.lastSeen)}, batchStack |-> ${tlaSeq(t.batchStack)}]`
  );
  const dataTla = `---- MODULE MultiStoreBatchTraceData ----\nEXTENDS Integers, Sequences\nTrace == <<\n  ${records.join(",\n  ")}\n>>\n====\n`;
  const res = runTlcTrace("MultiStoreBatchTrace", "MultiStoreBatchTraceData", dataTla);
  return { model: "MultiStoreBatch", name, steps: trace.length - 1, ...res };
}

const storeScenarios = [
  ["S1: basic global subscribe + write + unsub + write", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "set", key: "a", val: 1 },
    { type: "unsub", sub: "s1" },
    { type: "set", key: "a", val: 0 },
  ]],
  ["S2: dep-tracked key_a ignores b write, sees a write", [
    { type: "sub", sub: "s1", mode: "key_a" },
    { type: "set", key: "b", val: 1 },
    { type: "set", key: "a", val: 1 },
  ]],
  ["S3: no-op write (Object.is equal) skips notify", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "set", key: "a", val: 0 },
  ]],
  ["S4: batch defers writes and notifies once on commit", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "beginBatch" },
    { type: "set", key: "a", val: 1 },
    { type: "set", key: "b", val: 1 },
    { type: "commitBatch" },
  ]],
  ["S5: empty batch notifies zero subscribers (CE-6 fixed in jods@5.0.0)", [
    { type: "sub", sub: "s1", mode: "key_a" },
    { type: "sub", sub: "s2", mode: "global" },
    { type: "beginBatch" },
    { type: "commitBatch" },
  ]],
  ["S6: nested batch merges inner into outer", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "beginBatch" },
    { type: "set", key: "a", val: 1 },
    { type: "beginBatch" },
    { type: "set", key: "b", val: 1 },
    { type: "commitBatch" },
    { type: "commitBatch" },
  ]],
  ["S7: setState inside batch defers until commit (CE-8 fixed in PR #323)", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "beginBatch" },
    { type: "setState", key: "a", val: 1 },
    { type: "commitBatch" },
  ]],
  ["S8: onUpdate manual skip-first-run subscriber is notified by later proxy sets and batch commits (7.0 replacement for skipInitialCall)", [
    { type: "sub", sub: "s1", mode: "global", skipInitial: true },
    { type: "set", key: "a", val: 1 },
    { type: "beginBatch" },
    { type: "set", key: "b", val: 1 },
    { type: "commitBatch" },
  ]],
  ["S9: conditional dep is re-tracked after a flips to 1 and sees the b write (CE-11 fixed since f4c60f9)", [
    { type: "sub", sub: "s1", mode: "cond" },
    { type: "set", key: "a", val: 1 },
    { type: "set", key: "b", val: 1 },
  ]],
  ["S10: delete key notifies global and key_a subscribers", [
    { type: "sub", sub: "s1", mode: "key_a" },
    { type: "sub", sub: "s2", mode: "global" },
    { type: "delete", key: "a" },
  ]],
  ["S11: two subscribers, one unsubscribes before batch flush", [
    { type: "sub", sub: "s1", mode: "global" },
    { type: "sub", sub: "s2", mode: "key_a" },
    { type: "beginBatch" },
    { type: "set", key: "a", val: 1 },
    { type: "unsub", sub: "s2" },
    { type: "commitBatch" },
  ]],
  ["S12: multiple alternating writes with two modes", [
    { type: "sub", sub: "s1", mode: "key_a" },
    { type: "sub", sub: "s2", mode: "global" },
    { type: "set", key: "b", val: 1 },
    { type: "set", key: "a", val: 1 },
    { type: "set", key: "b", val: 0 },
    { type: "unsub", sub: "s1" },
    { type: "set", key: "a", val: 0 },
  ]],
];

const computedScenarios = [
  ["C1: read c1, write x outside batch, read c1 (fresh)", [
    { type: "readC1" }, { type: "writeX", val: 1 }, { type: "readC1" },
    { type: "writeX", val: 2 }, { type: "readC1" },
  ]],
  ["C2: read c2, write x outside batch, read c2 (fresh chained)", [
    { type: "readC2" }, { type: "writeX", val: 1 }, { type: "readC2" },
  ]],
  ["C3: mid-batch read c1 after writeX is fresh (CE-4 fixed since f4c60f9)", [
    { type: "readC1" }, { type: "beginBatch" }, { type: "writeX", val: 2 },
    { type: "readC1" }, { type: "commitBatch" }, { type: "readC1" },
  ]],
  ["C4: chained c2 is fresh after batch commit (CE-3 fixed since f4c60f9)", [
    { type: "readC1" }, { type: "readC2" }, { type: "beginBatch" },
    { type: "writeX", val: 2 }, { type: "commitBatch" },
    { type: "readC2" }, { type: "readC1" },
  ]],
  ["C5: lazy read after batch (never read before batch -> fresh)", [
    { type: "beginBatch" }, { type: "writeX", val: 1 }, { type: "commitBatch" }, { type: "readC2" },
  ]],
  ["C6: multiple writes inside batch then commit then write outside batch", [
    { type: "readC2" }, { type: "beginBatch" }, { type: "writeX", val: 1 },
    { type: "writeX", val: 2 }, { type: "commitBatch" }, { type: "readC2" },
    { type: "writeX", val: 0 }, { type: "readC2" },
  ]],
];

const multiStoreScenarios = [
  ["M1: independent writes to A and B outside batch", [
    { type: "write", store: "A", val: 1 },
    { type: "write", store: "B", val: 1 },
  ]],

  ["M4: sequential batches on A then B work normally", [
    { type: "startBatch", store: "A" },
    { type: "write", store: "A", val: 1 },
    { type: "endBatch" },
    { type: "startBatch", store: "B" },
    { type: "write", store: "B", val: 1 },
    { type: "endBatch" },
  ]],
  ["M5: throwing batch(A) after beginBatch() unwinds B from G.batches (FV-500-1 fixed in jods@5.0.2)", [
    { type: "throwOuterBatch", store: "A", inner: "B", val: 1 },
  ]],
];


// ---------------- HistoryCore traces ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function runHistoryScenario(name, opts, ops, mode = "v610") {
  const s = store({ count: 1 });
  const h = history(s, opts);
  const snap = (action, settled) => {
    const raw = Object.getOwnPropertyDescriptor(s, "dbl")?.value;
    const dbl = isComputed(raw) ? (s.count ? s.dbl / s.count : -2) : -1;
    // Side-effect-free observation of the 6.0 History API (PR #639):
    // length, currentIndex, canUndo, canRedo plus live count and dbl.
    return {
      len: h.length,
      cur: h.currentIndex,
      canUndo: h.canUndo,
      canRedo: h.canRedo,
      count: s.count,
      dbl,
      action,
      settled,
    };
  };
  const actionOf = (op) => ({
    write: "write",
    def: op.batch ? "assignComputedInBatch" : "assignComputed",
    del: "deleteComputed",
    back: "travel",
    forward: "travel",
    travel: "travel",
    flush: "flush",
    clear: "clear",
    destroy: "destroy",
    tick: "tick",
  })[op.type];
  // By default each step waits 15 ms so queueMicrotask(end) settles the open turn
  // before the next op. An op flagged { inWindow: true } runs synchronously right
  // after the previous op (same turn / inside the throttle window).
  await sleep(15);
  const trace = [snap("init", true)];
  for (const [i, op] of ops.entries()) {
    if (op.type === "write") s.count = op.val;
    else if (op.type === "def") {
      const c = computed(() => s.count * op.m);
      if (op.batch) batch(() => { s.dbl = c; }); else s.dbl = c;
    } else if (op.type === "del") delete s.dbl;
    else if (op.type === "back") h.undo();
    else if (op.type === "forward") h.redo();
    else if (op.type === "travel") h.travelTo(op.idx);
    else if (op.type === "flush") h.flush();
    else if (op.type === "clear") h.clear();
    else if (op.type === "destroy") h.destroy();
    else if (op.type === "tick") { await sleep(op.ms || 70); }
    const willSettle = op.type !== "tick" && !ops[i + 1]?.inWindow;
    if (willSettle) await sleep(15);
    trace.push(snap(actionOf(op), willSettle || op.type === "tick"));
  }
  h.destroy();
  const tlaBool = (b) => (b ? "TRUE" : "FALSE");
  const records = trace.map(
    (t) =>
      `[len |-> ${t.len}, cur |-> ${t.cur}, canUndo |-> ${tlaBool(t.canUndo)}, canRedo |-> ${tlaBool(t.canRedo)}, count |-> ${t.count}, dbl |-> ${t.dbl}, action |-> ${JSON.stringify(t.action)}, settled |-> ${tlaBool(t.settled)}]`
  );
  const dataTla = `---- MODULE HistoryCoreTraceData ----\nEXTENDS Integers, Sequences\nTraceMaxEntries == ${opts.maxEntries || 50}\nTrace == <<\n  ${records.join(",\n  ")}\n>>\n====\n`;
  const cfg = `CONSTANTS\n    Mode = "${mode}"\n    ThrottleMs = ${opts.throttleMs || 0}\n    StartActive = ${opts.active === false ? "FALSE" : "TRUE"}\n`;
  const res = runTlcTrace("HistoryCoreTrace", "HistoryCoreTraceData", dataTla, cfg);
  return { model: "HistoryCore", name, steps: trace.length - 1, observed: trace, ...res };
}

const historyScenarios = [
  ["H1: writes append steps; undo/redo move currentIndex", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "forward" }]],
  ["H2: write after undo truncates future steps", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 4 }]],
  ["H3: maxEntries=3 caps steps at 3 and drops oldest step", { maxEntries: 3 }, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "write", val: 4 }, { type: "write", val: 5 }]],
  ["H4: clear drops all steps; next write starts from step 1", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "clear" }, { type: "write", val: 4 }]],
  ["H5: destroy stops recording; undo still travels using stored steps", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "destroy" }, { type: "write", val: 4 }, { type: "back" }]],
  ["H6: computed defined at idx 1 survives undo to idx 0 (intentional stays() in 6.0)", {}, [
    { type: "write", val: 2 }, { type: "def", m: 2 }, { type: "back" }]],
  ["H7: computed defined at idx 0 survives undo/redo", {}, [
    { type: "def", m: 3 }, { type: "write", val: 2 }, { type: "back" }, { type: "forward" }]],
  ["H8: delete computed then travelTo(1) and travelTo(2) keeps computed deleted and lands on 2 (PR #650 / issue #649 fixed in 6.1.0)", {}, [
    { type: "def", m: 2 }, { type: "write", val: 2 }, { type: "del" }, { type: "write", val: 3 }, { type: "travel", idx: 1 }, { type: "travel", idx: 2 }]],
  ["H9: write synchronously right after undo is recorded immediately (#201 / HIST-1 fixed)", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 5, inWindow: true }]],
  ["H12: write synchronously right after undo with computed() defined is recorded (#201 fixed)", {}, [
    { type: "def", m: 2 }, { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 5, inWindow: true }]],
  ["H13: computed assigned inside batch() then replaced creates a step; undo restores the replacement (HIST-4/HIST-9 fixed)", {}, [
    { type: "def", m: 3, batch: true }, { type: "def", m: 4 }, { type: "write", val: 2 }, { type: "back" }]],
  ["H10: throttleMs=40 coalesces same-turn rapid writes and commits one step on window elapse (#116 fixed)", { throttleMs: 40 }, [
    { type: "write", val: 2, inWindow: true }, { type: "write", val: 3, inWindow: true }, { type: "tick", ms: 70 }]],
  ["H14: throttleMs=1000 flushes pending write before undo() (#116)", { throttleMs: 1000 }, [
    { type: "write", val: 2, inWindow: true }, { type: "back" }]],
  ["H11: active:false records nothing (length=0, currentIndex=0)", { active: false }, [
    { type: "write", val: 2 }, { type: "write", val: 3 }]],
];

const COMMIT = "c870fd0d60dd7eb44608b08bc0d652a8fa6973e0";
const EXPECTED_RETIRED = new Set(["M2", "M3"]);
const retiredMultiStoreScenarios = [
  [
    "M2",
    "M2: write to B inside A.batch notifies B immediately (per-store batch scoping)",
    "Per-store batch(store, fn)/beginBatch(store) was removed in 7.0; batch() is a single global depth counter that defers all stores until the outermost commit",
    "ea7d2abdf",
  ],
  [
    "M3",
    "M3: nested B.batch inside A.batch flushes B on inner exit (per-store batch scoping)",
    "Per-store batch(store, fn)/beginBatch(store) was removed in 7.0; inner commitBatch() only decrements the global depth counter and flushes all stores at the outermost commit",
    "ea7d2abdf",
  ],
];
const allResults = [];

async function runCase(model, name, traceLen, fn) {
  let r;
  try {
    r = await fn();
  } catch (err) {
    r = {
      model,
      name,
      steps: 0,
      ok: false,
      threw: true,
      traceLength: traceLen,
      initialStates: 0,
      statesGenerated: 0,
      distinctStates: 0,
      reachedEnd: false,
      error: "JS scenario threw: " + String((err && err.stack) || err),
    };
  }
  allResults.push(r);
  const tag = r.threw ? "ERROR" : r.ok ? "ADMITTED" : "DIVERGED";
  console.log(`[${tag}] ${r.model} | ${r.name} (${r.steps} steps)${r.error ? "\n  " + r.error : ""}`);
}

for (const [name, ops] of storeScenarios) {
  await runCase("StoreCore", name, ops.length + 1, () => runStoreScenario(name, ops));
}
for (const [name, ops] of computedScenarios) {
  await runCase("ComputedCore", name, ops.length + 1, () => runComputedScenario(name, ops));
}
for (const [name, ops] of multiStoreScenarios) {
  await runCase("MultiStoreBatch", name, ops.length + 1, () => runMultiStoreScenario(name, ops));
}
for (const [id, name, reason, removingCommit] of retiredMultiStoreScenarios) {
  const r = { model: "MultiStoreBatch", id, name, steps: 0, retired: true, reason, removingCommit };
  allResults.push(r);
  console.log(`[RETIRED] ${r.model} | ${r.name}`);
  console.log(`  Retired in ${removingCommit}: ${reason}`);
}
for (const [name, opts, ops] of historyScenarios) {
  await runCase("HistoryCore", name, ops.length + 1, () => runHistoryScenario(name, opts, ops));
}

const retired = allResults.filter((r) => r.retired);
const retiredIds = new Set(retired.map((r) => r.id));
const active = allResults.filter((r) => !r.retired);
const admitted = active.filter((r) => r.ok).length;
const errors = active.filter((r) => r.threw).length;
const diverged = active.filter((r) => !r.ok && !r.threw).length;
const totalSteps = active.reduce((acc, r) => acc + r.steps, 0);
console.log(`\nTrace validation summary: ${admitted}/${active.length} active traces admitted (${totalSteps} total JS transitions), ${diverged} diverged, ${errors} errors, ${retired.length} retired.`);

writeFileSync(
  resultsFile("trace-validation.json"),
  JSON.stringify(
    {
      commit: COMMIT,
      totalTraces: allResults.length,
      activeTraces: active.length,
      admitted,
      diverged,
      errors,
      retired: retired.length,
      expectedRetired: [...EXPECTED_RETIRED],
      totalSteps,
      results: allResults,
    },
    null,
    2
  )
);

const unexpectedRetired = [...retiredIds].filter((id) => !EXPECTED_RETIRED.has(id));
const missingRetired = [...EXPECTED_RETIRED].filter((id) => !retiredIds.has(id));
if (errors > 0 || diverged > 0 || admitted !== active.length || unexpectedRetired.length > 0 || missingRetired.length > 0) {
  console.error(`trace-validator mismatch: admitted=${admitted}/${active.length}, diverged=${diverged}, errors=${errors}, unexpectedRetired=${JSON.stringify(unexpectedRetired)}, missingRetired=${JSON.stringify(missingRetired)}`);
  process.exitCode = 1;
}
