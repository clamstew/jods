// Independent Checker #1: TLC Trace Validation against real clamstew/jods JS execution
import { execFileSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { JODS_INDEX_URL, JODS_HISTORY_URL, JODS_BATCH_URL, TLA_DIR, resolveTla2toolsJar, resolveJava, resultsFile } from "./paths.mjs";
const { store, computed } = await import(JODS_INDEX_URL());
const { history } = await import(JODS_HISTORY_URL());
const { batch, beginBatch, commitBatch } = await import(JODS_BATCH_URL());
/** Several keys in one step. */
const assign = (s, part) => batch(s, () => Object.assign(s, part));
/** The state of now. The subscriber that asks does not follow it: the inner one does, and stops. */
const look = (s) => {
  let state;
  s.subscribe(() => { state = { ...s }; })();
  return state;
};

const JAR = resolveTla2toolsJar();
const JAVA = resolveJava();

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

function runTlcOnce(traceModule, cfgPath) {
  try {
    const out = execFileSync(
      JAVA,
      [
        "-XX:+UseParallelGC",
        "-cp",
        JAR,
        "tlc2.TLC",
        "-cleanup",
        "-noGenerateSpecTE",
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
      const unsub = s.subscribe(() => {
        if (op.mode === "key_a") void s.a;
        else if (op.mode === "cond") {
          const av = s.a;
          if (av === 1) void s.b;
        }
        const st = look(s);
        lastSeen[id] = { a: "a" in st ? st.a : -1, b: "b" in st ? st.b : -1 };
        if (!isInit) waveNotified.add(id);
      }, op.skipInitial ? { skipInitialCall: true } : undefined);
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
    } else if (op.type === "setState") {
      assign(s, { [op.key]: op.val });
    } else if (op.type === "delete") {
      delete s[op.key];
    } else if (op.type === "beginBatch") {
      beginBatch(s);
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
    else if (op.type === "beginBatch") { beginBatch(s); inBatch = true; }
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
  stores.A.subscribe(() => { lastSeen.A = stores.A.v; });
  stores.B.subscribe(() => { lastSeen.B = stores.B.v; });
  const stack = [];

  const snap = () => ({
    val: { A: stores.A.v, B: stores.B.v },
    lastSeen: { ...lastSeen },
    batchStack: [...stack],
  });
  const trace = [snap()];

  for (const op of ops) {
    if (op.type === "startBatch") {
      beginBatch(stores[op.store]);
      stack.push(op.store);
    } else if (op.type === "endBatch") {
      const top = stack.pop();
      commitBatch();
    } else if (op.type === "write") {
      stores[op.store].v = op.val;
    } else if (op.type === "throwOuterBatch") {
      // Runs batch(op.store, () => { beginBatch(op.inner); inner.v = op.val; throw err; })
      // and records each atomic transition matching MultiStoreBatch.tla:
      // StartBatch(outer), StartBatch(inner), WriteStore(inner, val), ThrowOuterBatch(outer).
      const savedLen = stack.length;
      try {
        batch(stores[op.store], () => {
          stack.push(op.store);
          trace.push(snap());
          beginBatch(stores[op.inner]);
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
  ["S8: skipInitialCall subscriber is notified by later proxy sets and batch commits (CE-10 fixed since f4c60f9)", [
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
  ["M2: write to B inside A.batch notifies B at the outer commit (CE-2 fixed since f4c60f9)", [
    { type: "startBatch", store: "A" },
    { type: "write", store: "A", val: 1 },
    { type: "write", store: "B", val: 1 },
    { type: "endBatch" },
  ]],
  ["M3: nested B.batch inside A.batch flushes B and restores B quiet for later ordinary writes (CE-1 fixed in e3965a5f)", [
    { type: "startBatch", store: "A" },
    { type: "startBatch", store: "B" },
    { type: "write", store: "B", val: 1 },
    { type: "endBatch" },
    { type: "endBatch" },
    { type: "write", store: "B", val: 0 },
  ]],
  ["M4: sequential batches on A then B work normally", [
    { type: "startBatch", store: "A" },
    { type: "write", store: "A", val: 1 },
    { type: "endBatch" },
    { type: "startBatch", store: "B" },
    { type: "write", store: "B", val: 1 },
    { type: "endBatch" },
  ]],
  ["M5: throwing batch(A) after beginBatch(B) unwinds B from G.batches (FV-500-1 fixed in jods@5.0.2)", [
    { type: "throwOuterBatch", store: "A", inner: "B", val: 1 },
  ]],
];


// ---------------- HistoryCore traces ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function runHistoryScenario(name, opts, ops, mode = "main") {
  const s = store({ count: 1 });
  const h = history(s, opts);
  const snap = (action) => {
    const raw = s.getState().dbl;
    const dbl = typeof raw === "function" ? (s.count ? s.dbl / s.count : -2) : -1;
    // 6.0 History API (PR #639) removed getEntries()/getCurrentIndex(); reconstruct count sequence via travelTo()
    // when not inside an active throttle window (travelTo flushes open turns).
    const cur = h.currentIndex;
    const len = h.length;
    let entries;
    if (len === 0) {
      entries = [s.count];
    } else if (opts.throttleMs && action === "write") {
      entries = [s.count];
    } else {
      entries = [];
      for (let idx = 0; idx <= len; idx++) {
        h.travelTo(idx);
        entries.push(s.count);
      }
      h.travelTo(cur);
    }
    return { entries, cur, count: s.count, dbl, action };
  };
  const actionOf = (op) => ({
    write: "write",
    def: op.batch ? "assignComputedInBatch" : "assignComputed",
    del: "deleteComputed",
    plain: "overwritePlain",
    back: "travel",
    forward: "travel",
    travel: "travel",
    clear: "clear",
    destroy: "destroy",
    wait: "unlock",
    tick: "tick",
  })[op.type];
  // By default each step waits 15 ms so the ~10 ms isTimeTraveling window from a
  // preceding travel has elapsed (modelled by Unlock). An op flagged
  // { inWindow: true } runs synchronously right after the previous op, i.e.
  // inside that window, and is observed immediately.
  await sleep(15);
  const trace = [snap("init")];
  for (const [i, op] of ops.entries()) {
    if (op.type === "write") s.count = op.val;
    else if (op.type === "def") {
      const c = computed(() => s.count * op.m);
      if (op.batch) batch(s, () => { s.dbl = c; }); else s.dbl = c;
    } else if (op.type === "del") delete s.dbl;
    else if (op.type === "plain") s.dbl = op.val;
    else if (op.type === "back") h.undo();
    else if (op.type === "forward") h.redo();
    else if (op.type === "travel") h.travelTo(op.idx);
    else if (op.type === "clear") h.clear();
    else if (op.type === "destroy") h.destroy();
    else if (op.type === "wait") { /* let the 10 ms isTimeTraveling window expire */ }
    else if (op.type === "tick") { await sleep(op.ms || 70); }
    // Skip the wait when the NEXT op must run inside the window opened by this op
    // or when this op already waited for a throttle window (tick).
    if (op.type !== "tick" && !ops[i + 1]?.inWindow) await sleep(15);
    trace.push(snap(actionOf(op)));
  }
  h.destroy();
  const seq = (a) => "<<" + a.join(", ") + ">>";
  const records = trace.map((t) => `[entries |-> ${seq(t.entries)}, cur |-> ${t.cur}, count |-> ${t.count}, dbl |-> ${t.dbl}, action |-> ${JSON.stringify(t.action)}]`);
  const dataTla = `---- MODULE HistoryCoreTraceData ----\nEXTENDS Integers, Sequences\nTraceMaxEntries == ${opts.maxEntries || 50}\nTrace == <<\n  ${records.join(",\n  ")}\n>>\n====\n`;
  const cfg = `CONSTANTS\n    Mode = "${mode}"\n    ThrottleMs = ${opts.throttleMs || 0}\n    StartActive = ${opts.active === false ? "FALSE" : "TRUE"}\n`;
  const res = runTlcTrace("HistoryCoreTrace", "HistoryCoreTraceData", dataTla, cfg);
  return { model: "HistoryCore", name, steps: trace.length - 1, observed: trace, ...res };
}

const historyScenarios = [
  ["H1: writes append entries; back/forward move current index", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "forward" }]],
  ["H2: write after back truncates future entries", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 4 }]],
  ["H3: maxEntries=3 trims oldest entries", { maxEntries: 3 }, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "write", val: 4 }, { type: "write", val: 5 }]],
  ["H4: clear keeps only current entry; next write appends", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "clear" }, { type: "write", val: 4 }]],
  ["H5: destroy stops recording; back still travels", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "destroy" }, { type: "write", val: 4 }, { type: "back" }]],
  ["H6: computed defined at idx 1, back to idx 0 (computed restored before definition)", {}, [
    { type: "write", val: 2 }, { type: "def", m: 2 }, { type: "back" }]],
  ["H7: computed defined at idx 0, forward/back keeps it", {}, [
    { type: "def", m: 3 }, { type: "write", val: 2 }, { type: "back" }, { type: "forward" }]],
  ["H8: delete computed then travel away and back keeps it deleted (HIST-3 fixed in jods@5.0.0)", {}, [
    { type: "def", m: 2 }, { type: "write", val: 2 }, { type: "del" }, { type: "write", val: 3 }, { type: "travel", idx: 1 }, { type: "travel", idx: 2 }]],
  ["H9: write synchronously right after back is recorded immediately (#201 / HIST-1 fixed)", {}, [
    { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 5, inWindow: true }]],
  ["H12: write synchronously right after back with computed() defined is recorded (#201 fixed)", {}, [
    { type: "def", m: 2 }, { type: "write", val: 2 }, { type: "write", val: 3 }, { type: "back" }, { type: "write", val: 5, inWindow: true }]],
  // On main @ 97921d84 a computed assigned inside batch() is registered like one
  // assigned outside it, so replacing it with another computed and travelling
  // back restores the batch-assigned definition (on 40597ec the batch-assigned
  // computed was not registered; HIST-9). A plain overwrite of any computed now
  // throws, so the old "plain overwrite" step is no longer a legal JS operation.
  ["H13: computed assigned inside batch() then replaced at same index restores the later definition (HIST-4/HIST-9 fixed in jods@5.0.0)", {}, [
    { type: "def", m: 3, batch: true }, { type: "def", m: 4 }, { type: "write", val: 2 }, { type: "back" }]],
  ["H10: throttleMs=40 coalesces rapid writes and records trailing snapshot on window elapse (#116 fixed)", { throttleMs: 40 }, [
    { type: "write", val: 2, inWindow: true }, { type: "write", val: 3, inWindow: true }, { type: "tick", ms: 70 }]],
  ["H14: throttleMs=1000 flushes pending write before back() (#116)", { throttleMs: 1000 }, [
    { type: "write", val: 2, inWindow: true }, { type: "back" }]],
  ["H11: active:false records nothing", { active: false }, [
    { type: "write", val: 2 }, { type: "write", val: 3 }]],
];

const allResults = [];
for (const [name, ops] of storeScenarios) {
  const r = runStoreScenario(name, ops);
  allResults.push(r);
  console.log(`[${r.ok ? "ADMITTED" : "DIVERGED"}] ${r.model} | ${r.name} (${r.steps} steps)${r.error ? "\n  " + r.error : ""}`);
}
for (const [name, ops] of computedScenarios) {
  const r = runComputedScenario(name, ops);
  allResults.push(r);
  console.log(`[${r.ok ? "ADMITTED" : "DIVERGED"}] ${r.model} | ${r.name} (${r.steps} steps)${r.error ? "\n  " + r.error : ""}`);
}
for (const [name, ops] of multiStoreScenarios) {
  const r = runMultiStoreScenario(name, ops);
  allResults.push(r);
  console.log(`[${r.ok ? "ADMITTED" : "DIVERGED"}] ${r.model} | ${r.name} (${r.steps} steps)${r.error ? "\n  " + r.error : ""}`);
}

for (const [name, opts, ops] of historyScenarios) {
  let r;
  try {
    r = await runHistoryScenario(name, opts, ops);
  } catch (err) {
    // A JS exception while executing the scenario is a divergence, not a crash
    // of the whole checker.
    r = { model: "HistoryCore", name, steps: 0, ok: false, traceLength: ops.length + 1, initialStates: 0, statesGenerated: 0, distinctStates: 0, reachedEnd: false, error: "JS scenario threw: " + String(err && err.message || err) };
  }
  allResults.push(r);
  console.log(`[${r.ok ? "ADMITTED" : "DIVERGED"}] ${r.model} | ${r.name} (${r.steps} steps)${r.error ? "\n  " + r.error : ""}`);
}

const admitted = allResults.filter((r) => r.ok).length;
const diverged = allResults.filter((r) => !r.ok).length;
const totalSteps = allResults.reduce((acc, r) => acc + r.steps, 0);
console.log(`\nTrace validation summary: ${admitted}/${allResults.length} traces admitted (${totalSteps} total JS transitions), ${diverged} diverged.`);

writeFileSync(
  resultsFile("trace-validation.json"),
  JSON.stringify(
    {
      commit: "e434023bb4f601ccce682eec960a360a1d42bee9",
      totalTraces: allResults.length,
      admitted,
      diverged,
      totalSteps,
      results: allResults,
    },
    null,
    2
  )
);
