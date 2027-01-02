// Independent Checker #2: fast-check Property-Based Tests against clamstew/jods main @ 87869954c (jods@6.3.1; earlier baselines de73658a3, f2ed94d8c, 8c4d83ea, 39b5097f, 68e2f9654, e434023bb, 4edf0dba2, c479ad6ff, fea769bcf, 6259ec670, c3bacb887, 8482c1d9d, 6cd65753a, 97921d84, 81a06e9c, 2f11d16d, fc01b76f, a8e0affb, f4c60f9, e857da1)
import fc from "fast-check";
import { writeFileSync } from "node:fs";
import { JODS_INDEX_URL, JODS_HISTORY_URL, JODS_BATCH_URL, JODS_PERSIST_URL, JODS_PERSIST_LOCAL_URL, JODS_DIFF_URL, resultsFile } from "./paths.mjs";
const { store, computed, json, onUpdate } = await import(JODS_INDEX_URL());
const { diff } = await import(JODS_DIFF_URL());
const { history } = await import(JODS_HISTORY_URL());
const { batch, beginBatch, commitBatch } = await import(JODS_BATCH_URL());
/** Several keys in one step. */
const assign = (s, part) => batch(s, () => Object.assign(s, part));
const { persist: persistCore } = await import(JODS_PERSIST_URL());
const { persist: persistLocal } = await import(JODS_PERSIST_LOCAL_URL());

const COMMIT = "87869954c69813582cca7f749b1e81938f170a9b";
const NUM_RUNS = 200;
const BASE_SEED = 20261218;

const report = {
  commit: COMMIT,
  numRunsPerProperty: NUM_RUNS,
  baseSeed: BASE_SEED,
  properties: [],
};

function runProperty(id, name, tlaEquivalent, property, seedOffset = 0) {
  const seed = BASE_SEED + seedOffset;
  const res = fc.check(property, { numRuns: NUM_RUNS, seed });
  const entry = {
    id,
    name,
    tlaEquivalent,
    passed: !res.failed,
    numRuns: res.numRuns,
    numShrinks: res.numShrinks,
    seed: res.seed,
    path: res.counterexamplePath || null,
    shrunkCounterexample: res.counterexample || null,
    errorMessage: res.errorInstance ? String(res.errorInstance.message || res.errorInstance) : null,
  };
  report.properties.push(entry);
  console.log(
    `[${entry.passed ? "PASS" : "FAIL"}] ${id}: ${name} (runs=${entry.numRuns}, shrinks=${entry.numShrinks}, seed=${entry.seed})`
  );
  if (!entry.passed) {
    console.log("   Shrunk counterexample:", JSON.stringify(entry.shrunkCounterexample));
    console.log("   Error:", entry.errorMessage);
  }
}

// Op generators
const keyArb = fc.constantFrom("a", "b");
const valArb = fc.integer({ min: 0, max: 5 });

// PBT-1: NoNotifyAfterUnsub (mirrors StoreCore.NoNotifyAfterUnsub)
const subOpArb = fc.oneof(
  fc.record({ type: fc.constant("write"), key: keyArb, val: valArb }),
  fc.record({ type: fc.constant("batch"), key: keyArb, val: valArb }),
  fc.record({ type: fc.constant("assign"), key: keyArb, val: valArb }),
  fc.record({ type: fc.constant("unsub"), idx: fc.constantFrom(0, 1) }),
  fc.record({ type: fc.constant("resub"), idx: fc.constantFrom(0, 1), depTracked: fc.boolean() })
);

runProperty(
  "PBT-1",
  "No subscriber is notified after unsubscribing",
  "StoreCore.NoNotifyAfterUnsub",
  fc.property(fc.array(subOpArb, { minLength: 1, maxLength: 20 }), (ops) => {
    const s = store({ a: 0, b: 0 });
    const unsubscribed = [false, false];
    const unsubs = [null, null];
    let violated = false;

    const attach = (idx, depTracked) => {
      if (unsubs[idx]) unsubs[idx]();
      unsubscribed[idx] = false;
      let isInit = true;
      unsubs[idx] = s.subscribe(() => {
        if (depTracked) void s.a;
        if (!isInit && unsubscribed[idx]) violated = true;
      });
      isInit = false;
    };
    attach(0, false);
    attach(1, true);

    for (const op of ops) {
      if (op.type === "write") s[op.key] = op.val;
      else if (op.type === "batch") batch(s, () => { s[op.key] = op.val; });
      else if (op.type === "assign") assign(s, { [op.key]: op.val });
      else if (op.type === "unsub") {
        if (unsubs[op.idx]) {
          unsubs[op.idx]();
          unsubs[op.idx] = null;
          unsubscribed[op.idx] = true;
        }
      } else if (op.type === "resub") {
        attach(op.idx, op.depTracked);
      }
      if (violated) throw new Error("Notified after unsubscribe");
    }
    return true;
  }),
  1
);

// PBT-2: SingleNotifyPerProxyWrite (checks each subscriber notified <= 1 time per single write)
runProperty(
  "PBT-2",
  "Single proxy write notifies each active subscriber at most once",
  "StoreCore.SingleNotifyPerWrite (discovered via JS verification)",
  fc.property(
    fc.boolean(),
    fc.array(fc.record({ key: keyArb, val: valArb }), { minLength: 1, maxLength: 10 }),
    (depTracked, writes) => {
      const s = store({ a: 0, b: 0 });
      let calls = 0;
      s.subscribe(() => {
        if (depTracked) void s.a;
        calls++;
      });
      for (const w of writes) {
        const before = calls;
        s[w.key] = w.val;
        const delta = calls - before;
        if (delta > 1) {
          throw new Error(`Subscriber fired ${delta} times on single write ${w.key}=${w.val} (depTracked=${depTracked})`);
        }
      }
      return true;
    }
  ),
  2
);

// PBT-3: NoSpuriousEmptyBatchNotify (mirrors StoreCore.NoSpuriousEmptyBatchNotify)
runProperty(
  "PBT-3",
  "Empty batch does not notify subscribers",
  "StoreCore.NoSpuriousEmptyBatchNotify",
  fc.property(fc.boolean(), (depTracked) => {
    const s = store({ a: 0, b: 0 });
    let calls = 0;
    s.subscribe(() => {
      if (depTracked) void s.a;
      calls++;
    });
    const before = calls;
    batch(s, () => {});
    if (calls !== before) {
      throw new Error(`Empty batch triggered ${calls - before} spurious notification(s)`);
    }
    return true;
  }),
  3
);

// PBT-4: BatchAtomicity (no notifications mid-batch across single keys and Object.assign)
const batchInnerOpArb = fc.oneof(
  fc.record({ type: fc.constant("set"), key: keyArb, val: valArb }),
  fc.record({ type: fc.constant("assign"), key: keyArb, val: valArb })
);

runProperty(
  "PBT-4",
  "No subscriber notifications fire mid-batch (one key & Object.assign)",
  "StoreCore.NoNotifyInsideBatch",
  fc.property(fc.array(batchInnerOpArb, { minLength: 1, maxLength: 8 }), (innerOps) => {
    const s = store({ a: 0, b: 0 });
    let inBatch = false;
    let notifiedInBatch = false;
    s.subscribe(() => {
      if (inBatch) notifiedInBatch = true;
    });
    batch(s, () => {
      inBatch = true;
      for (const op of innerOps) {
        if (op.type === "set") s[op.key] = op.val;
        else assign(s, { [op.key]: op.val });
      }
      inBatch = false;
    });
    if (notifiedInBatch) throw new Error("Subscriber notified mid-batch");
    return true;
  }),
  4
);

// PBT-5: ComputedFreshness (single & chained computeds across writes and batches)
const compOpArb = fc.oneof(
  fc.record({ type: fc.constant("write"), val: valArb }),
  fc.record({ type: fc.constant("readC1") }),
  fc.record({ type: fc.constant("readC2") }),
  fc.record({
    type: fc.constant("batch"),
    writes: fc.array(valArb, { minLength: 1, maxLength: 3 }),
    readMidBatch: fc.boolean(),
  })
);

runProperty(
  "PBT-5",
  "Computed values (c1 = x+1, c2 = c1*2) are always fresh mid-batch and post-batch",
  "ComputedCore.C1FreshMidBatch + ComputedCore.C2FreshOutsideBatch",
  fc.property(fc.array(compOpArb, { minLength: 1, maxLength: 12 }), (ops) => {
    const s = store({ x: 0 });
    s.c1 = computed(() => s.x + 1);
    s.c2 = computed(() => s.c1 * 2);

    for (const op of ops) {
      if (op.type === "write") {
        s.x = op.val;
      } else if (op.type === "readC1") {
        const got = s.c1;
        const exp = s.x + 1;
        if (got !== exp) throw new Error(`Stale c1 outside batch: got ${got}, expected ${exp} (x=${s.x})`);
      } else if (op.type === "readC2") {
        const got = s.c2;
        const exp = (s.x + 1) * 2;
        if (got !== exp) throw new Error(`Stale c2 outside batch: got ${got}, expected ${exp} (x=${s.x})`);
      } else if (op.type === "batch") {
        batch(s, () => {
          for (const v of op.writes) {
            s.x = v;
            if (op.readMidBatch) {
              const got = s.c1;
              const exp = s.x + 1;
              if (got !== exp) throw new Error(`Stale c1 mid-batch: got ${got}, expected ${exp} (x=${s.x})`);
            }
          }
        });
      }
    }
    return true;
  }),
  5
);

// PBT-6: MultiStoreBatchIsolation (mirrors MultiStoreBatch.NoStuckQuietFlag & AllStoresNotifiedWhenIdle)
const multiOpArb = fc.oneof(
  fc.record({ type: fc.constant("write"), target: fc.constantFrom("A", "B"), val: valArb }),
  fc.record({
    type: fc.constant("batch"),
    owner: fc.constantFrom("A", "B"),
    innerTarget: fc.constantFrom("A", "B"),
    nestedBatch: fc.boolean(),
    val: valArb,
  })
);

runProperty(
  "PBT-6",
  "Multi-store batches preserve store isolation and never brick inner store notifications",
  "MultiStoreBatch.NoStuckQuietFlag + MultiStoreBatch.AllStoresNotifiedWhenIdle",
  fc.property(fc.array(multiOpArb, { minLength: 1, maxLength: 8 }), (ops) => {
    const stores = { A: store({ v: 0 }), B: store({ v: 0 }) };
    const lastSeen = { A: 0, B: 0 };
    stores.A.subscribe(() => { lastSeen.A = stores.A.v; });
    stores.B.subscribe(() => { lastSeen.B = stores.B.v; });

    for (const op of ops) {
      if (op.type === "write") {
        stores[op.target].v = op.val;
      } else if (op.type === "batch") {
        batch(stores[op.owner], () => {
          if (op.nestedBatch) {
            batch(stores[op.innerTarget], () => {
              stores[op.innerTarget].v = op.val;
            });
          } else {
            stores[op.innerTarget].v = op.val;
          }
        });
      }
      if (lastSeen.A !== stores.A.v || lastSeen.B !== stores.B.v) {
        throw new Error(
          `Store desync after idle: A(val=${stores.A.v}, seen=${lastSeen.A}), B(val=${stores.B.v}, seen=${lastSeen.B})`
        );
      }
    }
    return true;
  }),
  6
);

// PBT-7: SkipInitialCall receives subsequent proxy set notifications
runProperty(
  "PBT-7",
  "subscribe(fn, { skipInitialCall: true }) receives subsequent proxy writes",
  "StoreCore.LatestStateWhenIdle (skipInitialCall)",
  fc.property(fc.integer({ min: 1, max: 5 }), (v) => {
    const s = store({ a: 0 });
    const seen = [];
    s.subscribe(() => seen.push(s.a), { skipInitialCall: true });
    s.a = v;
    if (seen.length === 0 || seen[seen.length - 1] !== v) {
      throw new Error(`skipInitialCall subscriber missed write a=${v}; seen=${JSON.stringify(seen)}`);
    }
    return true;
  }),
  7
);


// ---------------------------------------------------------------------------
// History properties (HistoryCore), asynchronous because travelTo() keeps
// isTimeTraveling=true for ~10 ms in the older history engine. The current go() sets and clears going synchronously (src/history/core.ts:145,175).
// Reference model: an ideal undo history over snapshots of `count`, plus a
// ghost log of computed definitions/tombstones keyed by retained index.
// Waits 15 ms after every travel so the lock window does not interfere, except
// in PBT-H5 which deliberately writes inside the window.
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hval = (s) => (typeof s.getState().dbl === "function" ? `c${s.count ? s.dbl / s.count : "?"}` : "none");

async function runAsyncProperty(id, name, tlaEquivalent, property, seedOffset) {
  const seed = BASE_SEED + seedOffset;
  const res = await fc.check(property, { numRuns: NUM_RUNS, seed });
  const entry = {
    id, name, tlaEquivalent,
    passed: !res.failed,
    numRuns: res.numRuns,
    numShrinks: res.numShrinks,
    seed: res.seed,
    path: res.counterexamplePath || null,
    shrunkCounterexample: res.counterexample || null,
    errorMessage: res.errorInstance ? String(res.errorInstance.message || res.errorInstance) : null,
  };
  report.properties.push(entry);
  console.log(`[${entry.passed ? "PASS" : "FAIL"}] ${id}: ${name} (runs=${entry.numRuns}, shrinks=${entry.numShrinks}, seed=${entry.seed})`);
  if (!entry.passed) {
    console.log("   Shrunk counterexample:", JSON.stringify(entry.shrunkCounterexample));
    console.log("   Error:", entry.errorMessage);
  }
}

const histOpArb = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant("write"), val: fc.integer({ min: 1, max: 4 }) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("def"), m: fc.constantFrom(2, 3, 4), batch: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("del") }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("back") }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("forward") }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("travel"), idx: fc.integer({ min: 0, max: 6 }) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("clear") }) },
);

// Reference semantics: returns list of violations encountered.
const clonePlainState = (obj) => {
  const out = {};
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (typeof v === "function") continue;
    out[k] = typeof v === "object" && v !== null ? structuredClone(v) : v;
  }
  return out;
};
const reconstructStates = (s, h) => {
  const cur = h.currentIndex;
  const len = h.length;
  if (len === 0) return [clonePlainState(s.getState())];
  const states = [];
  for (let i = 0; i <= len; i++) {
    h.travelTo(i);
    states.push(clonePlainState(s.getState()));
  }
  h.travelTo(cur);
  return states;
};

async function runHistory(ops, maxEntries, checkComputed) {
  const s = store({ count: 1 });
  const h = history(s, maxEntries ? { maxEntries } : {});
  let ref = [1];
  let cur = 0;
  let glog = []; // { idx, def } def = multiplier or null
  let live = null;
  let destroyed = false;
  const viol = [];
  const glookup = (t) => {
    let best = -1;
    for (let i = 0; i < glog.length; i++) {
      if (glog[i].idx <= t && (best === -1 || glog[i].idx > glog[best].idx)) best = i;
    }
    return best === -1 ? null : glog[best].def;
  };
  const shift = (k) => { glog = glog.map((r) => ({ idx: Math.max(0, r.idx - k), def: r.def })); };
  for (const op of ops) {
    const tag = JSON.stringify(op);
    if (op.type === "write") {
      if (op.val === s.count) continue;
      s.count = op.val;
      await sleep(0);
      if (!destroyed) {
        ref = ref.slice(0, cur + 1);
        glog = glog.filter((r) => r.idx <= cur);
        ref.push(op.val);
        if (maxEntries && ref.length > maxEntries + 1) {
          const drop = ref.length - (maxEntries + 1);
          ref = ref.slice(drop);
          shift(drop);
        }
        cur = ref.length - 1;
      }
    } else if (op.type === "def") {
      const c = computed(() => s.count * op.m);
      if (op.batch) batch(s, () => { s.dbl = c; }); else s.dbl = c;
      live = op.m;
      glog.push({ idx: cur, def: op.m });
    } else if (op.type === "del") {
      if ("dbl" in s.getState()) { delete s.dbl; }
      live = null;
      glog.push({ idx: cur, def: null });
    } else if (op.type === "back" || op.type === "forward" || op.type === "travel") {
      let t = op.type === "back" ? Math.max(0, cur - 1) : op.type === "forward" ? Math.min(ref.length - 1, cur + 1) : Math.max(0, Math.min(ref.length - 1, op.idx));
      const valid = t !== cur;
      if (op.type === "back") h.undo(); else if (op.type === "forward") h.redo(); else h.travelTo(op.idx);
      await sleep(15);
      if (valid) {
        cur = t;
        if (s.count !== ref[cur]) viol.push(`${tag}: count=${s.count} expected ${ref[cur]}`);
        if (checkComputed) {
          const exp = glookup(cur);
          const got = hval(s);
          const expS = exp === null ? "none" : `c${exp}`;
          if (got !== expS) viol.push(`${tag}: computed ${got} expected ${expS} at idx ${cur}`);
        }
      }
    } else if (op.type === "clear") {
      h.clear();
      if (cur >= 0) {
        const d = glookup(cur);
        glog = [{ idx: 0, def: d }];
        ref = [ref[cur]];
        cur = 0;
      }
    }
    if (op.type !== "back" && op.type !== "forward" && op.type !== "travel") await sleep(0);
    // structural checks after every op
    if (!checkComputed) {
      const ents = reconstructStates(s, h).map((st) => st.count);
      if (h.currentIndex !== cur || h.length !== ref.length - 1 || JSON.stringify(ents) !== JSON.stringify(ref)) {
        viol.push(`${tag}: states ${JSON.stringify(ents)}@${h.currentIndex} (len=${h.length}) expected ${JSON.stringify(ref)}@${cur}`);
      }
    }
    if (viol.length) break;
  }
  return viol;
}

await runAsyncProperty(
  "PBT-H1",
  "History entries/currentIndex follow undo-stack semantics (writes, back, forward, travelTo, clear)",
  "HistoryCore.StateMatchesCurrentEntry (entries structure)",
  fc.asyncProperty(fc.array(histOpArb.filter ? histOpArb : histOpArb, { minLength: 1, maxLength: 12 }), async (ops) => {
    const v = await runHistory(ops.filter((o) => o.type !== "def" && o.type !== "del"), 0, false);
    if (v.length) throw new Error(v[0]);
    return true;
  }),
  11
);

await runAsyncProperty(
  "PBT-H2",
  "History entries respect maxEntries trimming (maxEntries = 3)",
  "HistoryCore addEntry trimming (src/history/core.ts:121)",
  fc.asyncProperty(fc.array(histOpArb, { minLength: 1, maxLength: 12 }), async (ops) => {
    const v = await runHistory(ops.filter((o) => o.type !== "def" && o.type !== "del"), 3, false);
    if (v.length) throw new Error(v[0]);
    return true;
  }),
  12
);

await runAsyncProperty(
  "PBT-H3",
  "After time travel, computed slot matches the definition live at that history index",
  "HistoryCore.ComputedMatchesHistoryPosition",
  fc.asyncProperty(fc.array(histOpArb, { minLength: 1, maxLength: 12 }), async (ops) => {
    const v = await runHistory(ops, 0, true);
    if (v.length) throw new Error(v[0]);
    return true;
  }),
  13
);

await runAsyncProperty(
  "PBT-H4",
  "After time travel with maxEntries=3 trimming, computed slot matches the definition live at that index",
  "HistoryCore.ComputedMatchesHistoryPosition (trim, pre-trim registry index)",
  fc.asyncProperty(fc.array(histOpArb, { minLength: 1, maxLength: 12 }), async (ops) => {
    const v = await runHistory(ops, 3, true);
    if (v.length) throw new Error(v[0]);
    return true;
  }),
  14
);

await runAsyncProperty(
  "PBT-H5",
  "A write issued synchronously right after back() is recorded as a new entry",
  "HistoryCore.StateMatchesCurrentEntry (going counter cleared synchronously in go(); replaces pre-6.0 isTimeTraveling 10 ms window)",
  fc.asyncProperty(fc.integer({ min: 2, max: 5 }), fc.integer({ min: 6, max: 9 }), async (a, b) => {
    const s = store({ count: 1 });
    const h = history(s);
    s.count = a;
    h.flush();
    await sleep(15);
    h.undo();
    s.count = b; // synchronously right after undo()
    await sleep(15);
    const ents = reconstructStates(s, h).map((st) => st.count);
    if (JSON.stringify(ents) !== JSON.stringify([1, b]) || s.count !== b || h.currentIndex !== 1) {
      throw new Error(`after undo() then immediate count=${b}: states=${JSON.stringify(ents)}@${h.currentIndex} (expected [1,${b}])`);
    }
    return true;
  }),
  15
);

await runAsyncProperty(
  "PBT-H6",
  "destroy() stops recording; later writes add no entries",
  "HistoryCore Destroy",
  fc.asyncProperty(fc.array(fc.integer({ min: 2, max: 9 }), { minLength: 1, maxLength: 5 }), async (vals) => {
    const s = store({ count: 1 });
    const h = history(s);
    h.destroy();
    for (const v of vals) { s.count = v; h.flush(); }
    if (h.length !== 0) throw new Error(`steps after destroy: ${h.length}`);
    return true;
  }),
  16
);

await runAsyncProperty(
  "PBT-H7",
  "throttleMs > 0 coalesces rapid writes, flushes before back()/clear(), and cancels on destroy()",
  "HistoryCore.ThrottleCoalescesWrites (#116)",
  fc.asyncProperty(
    fc.array(fc.integer({ min: 2, max: 9 }), { minLength: 2, maxLength: 6 }),
    fc.constantFrom("back", "clear", "destroy"),
    async (vals, endOp) => {
      const s = store({ count: 1 });
      const h = history(s, { throttleMs: 1000 });
      for (const v of vals) { s.count = v; await sleep(0); }
      if (h.length !== 1) {
        h.destroy();
        throw new Error(`uncoalesced steps during throttle window: ${h.length}`);
      }
      const last = vals[vals.length - 1];
      if (endOp === "back") {
        h.undo();
        const ents = reconstructStates(s, h).map((st) => st.count);
        h.destroy();
        if (JSON.stringify(ents) !== JSON.stringify([1, last]) || h.currentIndex !== 0 || s.count !== 1) {
          throw new Error(`undo() mismatch: states=${JSON.stringify(ents)}@${h.currentIndex} count=${s.count}`);
        }
      } else if (endOp === "clear") {
        h.clear();
        const len = h.length;
        const idx = h.currentIndex;
        h.destroy();
        if (len !== 0 || idx !== 0 || s.count !== last) {
          throw new Error(`clear() mismatch: len=${len} idx=${idx} count=${s.count}`);
        }
      } else {
        h.destroy();
        s.count = last + 10;
        await sleep(0);
        if (h.length !== 1) {
          throw new Error(`destroy() did not stop recording: steps=${h.length}`);
        }
      }
      return true;
    }
  ),
  17
);

// PBT-8: Top-level computed() keys are evaluated in subscribe/onUpdate snapshots (PR #199 / jods@3.1.0),
// prev carries the prior evaluated value, and getState() remains raw.
runProperty(
  "PBT-8",
  "Subscriber snapshots evaluate top-level computed() keys with accurate prev while getState() stays raw",
  "ComputedCore.BatchSnapshotFresh / CE-5 (#199)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 1, maxLength: 8 }),
    fc.boolean(),
    (vals, useBatch) => {
      const s = store({ x: 0 });
      s.c1 = computed(() => s.x + 1);
      s.c2 = computed(() => s.c1 * 2);
      const snaps = [];
      let prev = { c1: s.c1, c2: s.c2 }; // what (state, previous) gave until 5.0
      s.subscribe(() => {
        const cur = { c1: s.c1, c2: s.c2 };
        snaps.push({
          curC1: cur.c1,
          curC2: cur.c2,
          prevC1: prev.c1,
          prevC2: prev.c2,
          curType: typeof cur.c1,
          prevType: typeof prev.c1,
        });
        prev = cur;
      });
      if (typeof s.getState().c1 !== "function") {
        throw new Error("getState().c1 should stay raw computed function");
      }
      let expectedPrevX = 0;
      for (const v of vals) {
        if (v === s.x) continue;
        const prevLen = snaps.length;
        if (useBatch) {
          batch(s, () => { s.x = v; });
        } else {
          s.x = v;
        }
        if (snaps.length !== prevLen + 1) {
          throw new Error(`Expected 1 snapshot for write x=${v}, got ${snaps.length - prevLen}`);
        }
        const last = snaps[snaps.length - 1];
        if (last.curType !== "number" || last.prevType !== "number") {
          throw new Error(`Expected evaluated number snapshots, got cur=${last.curType}, prev=${last.prevType}`);
        }
        if (last.curC1 !== v + 1 || last.curC2 !== (v + 1) * 2) {
          throw new Error(`Stale current snapshot: cur=(${last.curC1},${last.curC2}) for x=${v}`);
        }
        if (last.prevC1 !== expectedPrevX + 1 || last.prevC2 !== (expectedPrevX + 1) * 2) {
          throw new Error(`Stale prev snapshot: prev=(${last.prevC1},${last.prevC2}) for prevX=${expectedPrevX}`);
        }
        expectedPrevX = v;
      }
      return true;
    }
  ),
  18
);

// PBT-H8: Nested object writes, nested deletes, and array mutations are recorded in history and undo cleanly (PR #198 / jods@3.1.0)
await runAsyncProperty(
  "PBT-H8",
  "Nested object writes, nested deletes, and array mutations record history entries and undo via back()",
  "HIST-10 (#198)",
  fc.asyncProperty(
    fc.array(
      fc.oneof(
        fc.record({ type: fc.constant("nestedSet"), val: fc.integer({ min: 1, max: 9 }) }),
        fc.record({ type: fc.constant("arrayPush"), val: fc.integer({ min: 1, max: 9 }) }),
        fc.record({ type: fc.constant("nestedDel") })
      ),
      { minLength: 1, maxLength: 5 }
    ),
    async (ops) => {
      const s = store({ o: { x: 0 }, a: [0] });
      const h = history(s);
      const expectedStates = [JSON.stringify({ o: { x: 0 }, a: [0] })];
      for (const op of ops) {
        const before = JSON.stringify(s.getState());
        if (op.type === "nestedSet") s.o.x = op.val;
        else if (op.type === "arrayPush") s.a.push(op.val);
        else delete s.o.x;
        h.flush();
        const after = JSON.stringify(s.getState());
        if (after !== before) expectedStates.push(after);
      }
      const recorded = reconstructStates(s, h).map((st) => JSON.stringify(st));
      if (JSON.stringify(recorded) !== JSON.stringify(expectedStates)) {
        throw new Error(`History mismatch: got ${JSON.stringify(recorded)}, expected ${JSON.stringify(expectedStates)}`);
      }
      if (expectedStates.length > 1) {
        h.undo();
        const afterBack = JSON.stringify(s.getState());
        const target = expectedStates[expectedStates.length - 2];
        if (afterBack !== target) {
          throw new Error(`After back(): live=${afterBack}, expected=${target}`);
        }
      }
      return true;
    }
  ),
  19
);


// PBT-H9: History keeps recording unrelated writes after back()/forward()/travelTo()
// even when a computed() property is active on the store (PR #206 / #201 / jods@3.1.1).
await runAsyncProperty(
  "PBT-H9",
  "History keeps recording unrelated writes after back()/forward()/travelTo() with computed() defined",
  "HistoryCore.StateMatchesCurrentEntry / #201 (#206)",
  fc.asyncProperty(
    fc.integer({ min: 1, max: 10 }),
    fc.integer({ min: 11, max: 20 }),
    fc.integer({ min: 21, max: 30 }),
    async (v1, v2, v3) => {
      const s = store({ count: 0, note: "a" });
      s.doubled = computed(() => s.count * 2);
      const h = history(s);
      s.count = v1; h.flush();
      s.note = "b"; h.flush();
      s.count = v2; h.flush();
      h.undo(); // undo count=v2
      h.redo(); // redo count=v2
      // Unrelated write right after redo()
      s.note = "f" + v3; h.flush();
      const curFwd = reconstructStates(s, h)[h.currentIndex];
      if (!curFwd || curFwd.note !== "f" + v3) {
        throw new Error(`Post-redo unrelated write dropped with computed(): cur=${JSON.stringify(curFwd)}`);
      }
      h.undo(); // undo note="f"+v3
      // Unrelated write (does not touch computed dependency 'count') right after undo()
      s.note = "c" + v3; h.flush();
      const cur = reconstructStates(s, h)[h.currentIndex];
      if (!cur || cur.note !== "c" + v3) {
        throw new Error(`Post-undo unrelated write dropped with computed(): cur=${JSON.stringify(cur)}`);
      }
      // travelTo(0) then another unrelated write
      h.travelTo(0);
      s.note = "d" + v3; h.flush();
      const cur2 = reconstructStates(s, h)[h.currentIndex];
      if (!cur2 || cur2.note !== "d" + v3) {
        throw new Error(`Post-travelTo unrelated write dropped with computed(): cur=${JSON.stringify(cur2)}`);
      }
      h.destroy();
      return true;
    }
  ),
  20
);

// PBT-9: json(store) refreshes cross-store computed() values on foreign store writes
// and keeps cached root identity when computed values are unchanged (PR #209 / #203 / jods@3.1.1).
runProperty(
  "PBT-9",
  "json(store) refreshes cross-store computed() values on foreign writes and reuses root when unchanged",
  "src/json/index.ts:37-61 json() / #203 (#209)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 1, maxLength: 6 }),
    (foreignVals) => {
      const foreign = store({ rate: 2 });
      const local = store({ qty: 3, nested: { label: "x" } });
      local.total = computed(() => local.qty * foreign.rate);
      let snap = json(local);
      if (snap.total !== 6) {
        throw new Error(`Initial json().total=${snap.total}, expected 6`);
      }
      // Re-reading without changes must keep cached root reference
      const snapSame = json(local);
      if (snapSame !== snap) {
        throw new Error("Expected cached json() root reference when no values changed");
      }
      for (const r of foreignVals) {
        const prevRate = foreign.rate;
        foreign.rate = r;
        const nextSnap = json(local);
        if (nextSnap.total !== local.qty * r) {
          throw new Error(`Stale cross-store computed in json(): got ${nextSnap.total}, expected ${local.qty * r}`);
        }
        if (r === prevRate && nextSnap !== snap) {
          throw new Error("Expected cached json() root reference on no-op foreign write");
        }
        snap = nextSnap;
      }
      return true;
    }
  ),
  21
);

// PBT-10: Object.assign() in a batch bumps STORE_GEN before notifying subscribers so json(store)
// inside subscribe() and onUpdate() sees the updated state (PR #221 / #218 / jods@3.2.0).
runProperty(
  "PBT-10",
  "Object.assign() in a batch bumps STORE_GEN before notifying subscribers so json(store) is fresh inside subscribe()/onUpdate()",
  "src/core/store/engine.ts:245, 262-263 wake() increments G.gen and queues batched writes / #218 (#221)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 1, maxLength: 6 }),
    (vals) => {
      const s = store({ count: 0, label: "init" });
      // Prime json(s) cache before subscribing and writing
      const initSnap = json(s);
      if (initSnap.count !== 0 || initSnap.label !== "init") {
        throw new Error(`Unexpected initial json(s): ${JSON.stringify(initSnap)}`);
      }
      let expectedCount = 0;
      let expectedLabel = "init";
      let subCalls = 0;
      let updateCalls = 0;
      let subError = null;
      const unsub1 = s.subscribe(() => {
        subCalls++;
        const snap = json(s);
        if (snap.count !== expectedCount || snap.label !== expectedLabel) {
          subError ??= new Error(
            `Stale json(s) in subscribe(): got ${JSON.stringify(snap)}, expected {count:${expectedCount},label:${expectedLabel}}`
          );
        }
      });
      const unsub2 = onUpdate(s, () => {
        updateCalls++;
        const snap = json(s);
        if (snap.count !== expectedCount || snap.label !== expectedLabel) {
          subError ??= new Error(
            `Stale json(s) in onUpdate(): got ${JSON.stringify(snap)}, expected {count:${expectedCount},label:${expectedLabel}}`
          );
        }
      });
      let changedCount = 0;
      for (let i = 0; i < vals.length; i++) {
        const nextCount = vals[i];
        const nextLabel = "v" + i + "_" + nextCount;
        // Prime json(s) right before the write so cache matches current STORE_GEN
        json(s);
        expectedCount = nextCount;
        expectedLabel = nextLabel;
        changedCount++;
        assign(s, { count: nextCount, label: nextLabel });
        if (subError) {
          unsub1();
          unsub2();
          throw subError;
        }
        const postSnap = json(s);
        if (postSnap.count !== nextCount || postSnap.label !== nextLabel) {
          unsub1();
          unsub2();
          throw new Error(`Stale json(s) after the write: got ${JSON.stringify(postSnap)}`);
        }
      }
      unsub1();
      unsub2();
      if (subCalls < changedCount || updateCalls < changedCount) {
        throw new Error(`Expected at least ${changedCount} callbacks, got subscribe=${subCalls}, onUpdate=${updateCalls}`);
      }
      return true;
    }
  ),
  22
);


// PBT-11: jods/persist and jods/persist/local snapshot rehydration preserves live nested
// computed() properties and skips __proto__, constructor, and prototype keys (PR #234 / jods@3.3.0).
runProperty(
  "PBT-11",
  "jods/persist & jods/persist/local rehydration preserves live nested computed() and skips prototype keys",
  "src/persist/web-storage.ts (bad, merge, put) & src/persist/utils.ts (isUnsafePersistKey, applyDataToTarget) / #234",
  fc.property(
    fc.record({
      price: fc.integer({ min: 1, max: 100 }),
      qty: fc.integer({ min: 1, max: 20 }),
      nextPrice: fc.integer({ min: 1, max: 100 }),
      tags: fc.array(fc.string({ minLength: 1, maxLength: 6 }), { minLength: 0, maxLength: 4 }),
      spoofedTotal: fc.integer({ min: -999, max: -1 }),
    }),
    ({ price, qty, nextPrice, tags, spoofedTotal }) => {
      // Build raw JSON string so "__proto__" is parsed as an own property by JSON.parse
      const payload =
        '{"__proto__":{"jodsPollutedTop":1},"constructor":{"prototype":{"jodsPollutedCtor":2}},' +
        '"prototype":{"jodsPollutedProto":3},"cart":{"__proto__":{"jodsPollutedNested":4},' +
        '"constructor":{"prototype":{"jodsPollutedNestedCtor":5}},"prototype":{"jodsPollutedNestedProto":6},' +
        `"price":${price},"qty":${qty},"total":${spoofedTotal},"tags":${JSON.stringify(tags)}}}`;

      const assertNoPollution = (label, targetStore) => {
        if (
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedTop") ||
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedCtor") ||
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedProto") ||
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedNested") ||
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedNestedCtor") ||
          Object.prototype.hasOwnProperty.call(Object.prototype, "jodsPollutedNestedProto")
        ) {
          throw new Error(`${label} allowed prototype pollution`);
        }
        if (
          Object.prototype.hasOwnProperty.call(targetStore, "prototype") ||
          Object.prototype.hasOwnProperty.call(targetStore.cart, "prototype")
        ) {
          throw new Error(`${label} copied unsafe 'prototype' key onto store`);
        }
      };

      // 1) jods/persist/local (web-storage.ts merge/put/bad)
      const mem = new Map([["pbt11-local", payload]]);
      const mockStorage = {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
        removeItem: (k) => mem.delete(k),
      };
      const prevLS = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
      Object.defineProperty(globalThis, "localStorage", {
        value: mockStorage,
        configurable: true,
        writable: true,
      });
      globalThis.window = globalThis; // a page, not a server
      try {
        const s1 = store({
          cart: {
            price: 0,
            qty: 0,
            tags: ["old1", "old2", "old3"],
          },
        });
        s1.cart.total = computed(() => s1.cart.price * s1.cart.qty);
        const stop1 = persistLocal(s1, "pbt11-local", { debounceMs: 0 });
        try {
          if (s1.cart.price !== price || s1.cart.qty !== qty) {
            throw new Error(`persist/local did not rehydrate nested fields: ${JSON.stringify(json(s1))}`);
          }
          if (s1.cart.tags.length !== tags.length || s1.cart.tags.some((t, i) => t !== tags[i])) {
            throw new Error(`persist/local did not merge nested array: got ${JSON.stringify(s1.cart.tags)}, expected ${JSON.stringify(tags)}`);
          }
          if (s1.cart.total !== price * qty) {
            throw new Error(`persist/local overwrote nested computed(): got ${s1.cart.total}, expected ${price * qty}`);
          }
          s1.cart.price = nextPrice;
          if (s1.cart.total !== nextPrice * qty) {
            throw new Error(`persist/local nested computed() no longer reactive: got ${s1.cart.total}, expected ${nextPrice * qty}`);
          }
          assertNoPollution("persist/local", s1);
        } finally {
          stop1();
        }
      } finally {
        if (prevLS) Object.defineProperty(globalThis, "localStorage", prevLS);
        else delete globalThis.localStorage;
        delete globalThis.window;
      }

      // 2) jods/persist (utils.ts isUnsafePersistKey / applyDataToTarget)
      const memCore = new Map([["pbt11-core", payload]]);
      const coreStorage = {
        getItem: (k) => (memCore.has(k) ? memCore.get(k) : null),
        setItem: (k, v) => memCore.set(k, String(v)),
        removeItem: (k) => memCore.delete(k),
      };
      const s2 = store({
        cart: {
          price: 0,
          qty: 0,
          tags: ["old1", "old2", "old3"],
        },
      });
      s2.cart.total = computed(() => s2.cart.price * s2.cart.qty);
      const stop2 = persistCore(coreStorage, s2, { key: "pbt11-core", debounceMs: 0 });
      try {
        if (s2.cart.price !== price || s2.cart.qty !== qty) {
          throw new Error(`jods/persist did not rehydrate nested fields: ${JSON.stringify(json(s2))}`);
        }
        if (s2.cart.tags.length !== tags.length || s2.cart.tags.some((t, i) => t !== tags[i])) {
          throw new Error(`jods/persist did not merge nested array: got ${JSON.stringify(s2.cart.tags)}, expected ${JSON.stringify(tags)}`);
        }
        if (s2.cart.total !== price * qty) {
          throw new Error(`jods/persist overwrote nested computed(): got ${s2.cart.total}, expected ${price * qty}`);
        }
        s2.cart.price = nextPrice;
        if (s2.cart.total !== nextPrice * qty) {
          throw new Error(`jods/persist nested computed() no longer reactive: got ${s2.cart.total}, expected ${nextPrice * qty}`);
        }
        assertNoPollution("jods/persist", s2);
      } finally {
        stop2();
      }

      return true;
    }
  ),
  23
);

// PBT-H10: Reactive history navigation (canBack, canForward, currentIndex, entries)
// notifies computed() and subscribe() readers and commits navigation state before
// same-store subscribers run (jods@3.4.0: fedcedab..37157624).
runProperty(
  "PBT-H10",
  "Reactive history navigation (canUndo/canRedo/currentIndex/entries) notifies computed() & subscribe() with fresh pre-notify state",
  "src/history/core.ts:73-82,179-195 (reactive live getters)",
  fc.property(
    fc.array(
      fc.oneof(
        fc.record({ type: fc.constant("write"), val: fc.integer({ min: 1, max: 30 }) }),
        fc.record({ type: fc.constant("back") }),
        fc.record({ type: fc.constant("forward") }),
        fc.record({ type: fc.constant("clear") })
      ),
      { minLength: 1, maxLength: 12 }
    ),
    (ops) => {
      const s = store({ count: 0 });
      const h = history(s);
      const nav = store({
        summary: computed(
          () => `${h.currentIndex}/${h.length}:${h.canUndo ? 1 : 0}:${h.canRedo ? 1 : 0}`
        ),
      });

      const seenMixed = [];
      let mixedError = null;
      const unsubMixed = s.subscribe(() => {
        const cur = s.count;
        const idx = h.currentIndex;
        const len = h.length;
        if (idx < 0 || idx > len || h.canUndo !== (idx > 0) || h.canRedo !== (idx < len)) {
          mixedError ??= new Error(
            `Inconsistent history nav in same-store subscriber: store.count=${cur}, idx=${idx}, len=${len}, canUndo=${h.canUndo}, canRedo=${h.canRedo}`
          );
        }
        seenMixed.push([cur, idx, h.canUndo, h.canRedo]);
      });

      const entriesOnly = store({
        len: computed(() => h.length),
      });
      const seenEntriesLen = [];
      const unsubEntries = entriesOnly.subscribe(() => {
        seenEntriesLen.push(entriesOnly.len);
      });

      const seenNav = [];
      const unsubNav = nav.subscribe(() => {
        seenNav.push(nav.summary);
      });

      try {
        for (const op of ops) {
          if (op.type === "write") {
            s.count = op.val;
            h.flush();
          } else if (op.type === "back") {
            h.undo();
          } else if (op.type === "forward") {
            h.redo();
          } else if (op.type === "clear") {
            h.clear();
          }
          if (mixedError) throw mixedError;
          const expectedSummary = `${h.currentIndex}/${h.length}:${h.currentIndex > 0 ? 1 : 0}:${h.currentIndex < h.length ? 1 : 0}`;
          if (nav.summary !== expectedSummary) {
            throw new Error(`Stale computed() nav summary after ${op.type}: got ${nav.summary}, expected ${expectedSummary}`);
          }
          if (seenNav[seenNav.length - 1] !== expectedSummary) {
            throw new Error(`Subscriber missed reactive nav update after ${op.type}: last=${seenNav[seenNav.length - 1]}, expected=${expectedSummary}`);
          }
          const expectedLen = h.length;
          if (entriesOnly.len !== expectedLen || seenEntriesLen[seenEntriesLen.length - 1] !== expectedLen) {
            throw new Error(`length-only reader missed ${op.type} update (#573): len=${entriesOnly.len}, last=${seenEntriesLen[seenEntriesLen.length - 1]}, expected=${expectedLen}`);
          }
        }
      } finally {
        unsubMixed();
        unsubEntries();
        unsubNav();
        h.destroy();
      }
      return true;
    }
  ),
  24
);

// PBT-12: Delete tombstone pruning (pruneIdleTombstones), assign proxy-target sync,
// and ancestor-pair cycle/DAG diffing (jods@3.4.0: a7370b0b, d7f10f1e, 71d460a9, 68600702).
runProperty(
  "PBT-12",
  "Delete tracking notifies computed & subscribers and detaches on unsub; Object.assign() syncs proxy target; diff handles DAGs and cycles",
  "src/core/store/engine.ts:171-174, 440-450, 539-550; src/diff/walk.ts:8-90",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 2, maxLength: 6 }),
    (vals) => {
      // 1) Delete tracking & watcher detachment in 5.0.0 read-log engine (no per-key signal tombstones)
      const s = store({ keep: 0, temp: vals[0] });
      const node = s[Symbol.for("jods.n")];
      s.sum = computed(() => (s.temp ?? 0) + s.keep);
      const before = s.sum;
      if (before !== vals[0]) throw new Error(`Initial computed sum=${before}, expected ${vals[0]}`);
      delete s.temp;
      if (s.sum !== 0) throw new Error(`After delete s.temp, s.sum=${s.sum}, expected 0`);
      s.temp = vals[1];
      if (s.sum !== vals[1]) throw new Error(`After re-adding s.temp, s.sum=${s.sum}, expected ${vals[1]}`);
      // Idle key with no subscribers or computed leaves no watchers behind on delete
      s.ephemeral = vals[1];
      delete s.ephemeral;
      if ("ephemeral" in s) throw new Error("Deleted key 'ephemeral' still present on store");
      // Key held by a key-tracking subscriber notifies on delete & re-add, and detaches cleanly on unsubscribe
      s.watched = vals[0];
      const seenWatched = [];
      const unsub = s.subscribe(() => {
        seenWatched.push(s.watched);
      });
      const watchersWhileActive = node.w.size;
      if (watchersWhileActive < 1) throw new Error("Active subscriber not registered on store node");
      delete s.watched;
      if (seenWatched[seenWatched.length - 1] !== undefined) {
        unsub();
        throw new Error(`Deleting watched key did not notify subscriber: seen=${JSON.stringify(seenWatched)}`);
      }
      s.watched = vals[1];
      if (seenWatched[seenWatched.length - 1] !== vals[1]) {
        unsub();
        throw new Error(`Revived watched key did not notify subscriber: seen=${JSON.stringify(seenWatched)}`);
      }
      delete s.watched;
      unsub();
      if (node.w.size >= watchersWhileActive) {
        throw new Error(`Unsubscribed watcher was not detached from store node (size=${node.w.size})`);
      }

      // 2) Object.assign() syncs new and existing keys onto proxy target (68600702)
      const s2 = store({ a: 1 });
      assign(s2, { a: vals[0], added: vals[1] });
      if (!("added" in s2) || s2.a !== vals[0] || s2.added !== vals[1]) {
        throw new Error(`Object.assign() did not sync store state: ${JSON.stringify(json(s2))}`);
      }
      const keys = Object.keys(s2);
      if (!keys.includes("a") || !keys.includes("added")) {
        throw new Error(`Assigned keys missing from Object.keys: ${JSON.stringify(keys)}`);
      }

      // 3) diff() compares shared DAG branches and terminates on cycles (a7370b0b)
      const shared = { n: vals[0] };
      const dagA = { left: shared, right: shared };
      const dagB = { left: { n: vals[0] }, right: { n: vals[0] + 1 } };
      const d = diff(dagA, dagB);
      if (!d || !d.right || d.right.n?.__old !== vals[0] || d.right.n?.__new !== vals[0] + 1) {
        throw new Error(`diff() missed difference on second branch of shared DAG: ${JSON.stringify(d)}`);
      }
      const cycA = { v: vals[0] };
      cycA.self = cycA;
      const cycB = { v: vals[0] };
      cycB.self = cycB;
      if (diff(cycA, cycB) !== undefined) {
        throw new Error("diff() reported difference for structurally equal cyclic objects");
      }

      return true;
    }
  ),
  25
);


// PBT-H11: undo() / redo() API (PR #424, #455) works both bound and destructured.
runProperty(
  "PBT-H11",
  "history undo()/redo() and destructured unbound undo/redo match state transitions (#424, #455)",
  "src/history/core.ts (undo/redo/canUndo/canRedo)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 2, maxLength: 6 }),
    (vals) => {
      const s = store({ v: 0 });
      const h = history(s);
      const { undo, redo } = h;
      const expected = [0];
      for (const v of vals) {
        if (s.v !== v) {
          s.v = v;
          h.flush();
          expected.push(v);
        }
      }
      let idx = expected.length - 1;
      while (idx > 0) {
        if (!h.canUndo) throw new Error(`Expected canUndo=true at idx=${idx}`);
        undo();
        idx--;
        if (s.v !== expected[idx]) throw new Error(`After undo to idx=${idx}: got ${s.v}, expected ${expected[idx]}`);
      }
      if (h.canUndo) throw new Error("Expected canUndo=false at idx=0");
      while (idx < expected.length - 1) {
        if (!h.canRedo) throw new Error(`Expected canRedo=true at idx=${idx}`);
        redo();
        idx++;
        if (s.v !== expected[idx]) throw new Error(`After redo to idx=${idx}: got ${s.v}, expected ${expected[idx]}`);
      }
      if (h.canRedo) throw new Error("Expected canRedo=false at head");
      h.destroy();
      return true;
    }
  ),
  26
);

// PBT-13: Store inside a store propagates child writes made by child's own reference (#444).
runProperty(
  "PBT-13",
  "A store nested inside another store notifies parent subscribers when written via child reference (#444)",
  "src/core/store/engine.ts:253-260 (nested store forwarding)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 6 }),
    (vals) => {
      const child = store({ n: 0 });
      const parent = store({ child });
      const seen = [];
      const unsub = parent.subscribe(() => {
        seen.push(parent.child.n);
      });
      for (const v of vals) {
        if (child.n !== v) {
          child.n = v;
          if (seen[seen.length - 1] !== v) {
            unsub();
            throw new Error(`Parent subscriber missed child.n=${v}; seen=${JSON.stringify(seen)}`);
          }
        }
      }
      unsub();
      return true;
    }
  ),
  27
);

// PBT-14: Global subscriber stays subscribed after a run that reads no keys (#499).
runProperty(
  "PBT-14",
  "A whole-store subscriber keeps firing after a callback run that reads zero keys (#499)",
  "src/core/store/engine.ts:468-471, 508-520 (whole-store tracking)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 2, maxLength: 6 }),
    (vals) => {
      const s = store({ a: 0, b: 0 });
      let calls = 0;
      const unsub = s.subscribe((_state) => {
        // Deliberately reads no keys on s or _state
        calls++;
      });
      const initialCalls = calls;
      let expectedWrites = 0;
      for (const v of vals) {
        if (s.a !== v) {
          s.a = v;
          expectedWrites++;
        }
      }
      unsub();
      if (calls !== initialCalls + expectedWrites) {
        throw new Error(`Expected ${initialCalls + expectedWrites} calls, got ${calls}`);
      }
      return true;
    }
  ),
  28
);

// PBT-15: batch() cleans up per-store queues so subsequent ordinary writes behave cleanly (#528).
runProperty(
  "PBT-15",
  "batch() cleans up per-store batch queues after commit so ordinary writes notify accurately (#528)",
  "src/batch/index.ts:31-48 (batch); src/core/store/engine.ts:342-356 (deliver, close)",
  fc.property(
    fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 2, maxLength: 6 }),
    (vals) => {
      const s = store({ x: 0, y: 0 });
      const seen = [];
      const unsub = s.subscribe(() => {
        seen.push(s.x);
      });
      batch(s, () => {
        s.x = vals[0];
        s.y = vals[0];
      });
      if (seen[seen.length - 1] !== vals[0]) {
        unsub();
        throw new Error(`After batch, last seen x=${seen[seen.length - 1]}, expected ${vals[0]}`);
      }
      for (let i = 1; i < vals.length; i++) {
        if (s.x !== vals[i]) {
          const prevLen = seen.length;
          s.x = vals[i];
          if (seen.length !== prevLen + 1 || seen[seen.length - 1] !== vals[i]) {
            unsub();
            throw new Error(`Post-batch write x=${vals[i]} produced seen=${JSON.stringify(seen)}`);
          }
        }
      }
      unsub();
      return true;
    }
  ),
  29
);

// PBT-H12: Date, Map, and Set survive history undo() (#494).
runProperty(
  "PBT-H12",
  "Date, Map, and Set values survive history undo() without losing type or entries (#494)",
  "src/history/snapshot.ts (structured cloning of Date/Map/Set)",
  fc.property(
    fc.integer({ min: 1_700_000_000_000, max: 1_800_000_000_000 }),
    fc.integer({ min: 1, max: 50 }),
    (ts, n) => {
      const d0 = new Date(ts);
      const m0 = new Map([["k", n]]);
      const set0 = new Set([n, n + 1]);
      const s = store({ d: d0, m: m0, set: set0 });
      const h = history(s);
      s.d = new Date(ts + 1000);
      s.m = new Map([["k", n + 10]]);
      s.set = new Set([n + 20]);
      h.undo();
      h.undo();
      h.undo();
      const ok =
        s.d instanceof Date &&
        s.d.getTime() === ts &&
        s.m instanceof Map &&
        s.m.get("k") === n &&
        s.set instanceof Set &&
        s.set.has(n) &&
        s.set.has(n + 1);
      h.destroy();
      if (!ok) {
        throw new Error(`Date/Map/Set did not survive undo: d=${s.d}, m=${s.m}, set=${s.set}`);
      }
      return true;
    }
  ),
  30
);


// PBT-16: peek() distinguishes thrown vs returned identical primitives in jods@5.0.0 (#530 fix).
runProperty(
  "PBT-16",
  "Subscriber is notified when a computed() or getter switches from throwing a primitive to returning that same primitive",
  "src/core/store/engine.ts:176-182 (peek), 625 (c.h)",
  fc.property(
    fc.oneof(fc.string({ minLength: 1, maxLength: 12 }), fc.integer({ min: -50, max: 50 })),
    (val) => {
      const s = store({
        fail: true,
        v: computed(function () {
          if (this.fail) throw val;
          return val;
        }),
      });
      const seen = [];
      const unsub = s.subscribe(() => {
        try {
          seen.push(["VAL", s.v]);
        } catch (e) {
          seen.push(["ERR", e]);
        }
      });
      s.fail = false;
      unsub();
      if (seen.length !== 2 || seen[0][0] !== "ERR" || seen[1][0] !== "VAL" || !Object.is(seen[1][1], val)) {
        throw new Error(`Expected ERR then VAL for ${JSON.stringify(val)}, got ${JSON.stringify(seen)}`);
      }
      return true;
    }
  ),
  31
);

// PBT-17: FV-500-1 - throwing batch(A, fn) after beginBatch(B) must not leak B on G.batches.
runProperty(
  "PBT-17",
  "Throwing batch(A, fn) after beginBatch(B) must not leave store B stuck in an open batch (FV-500-1)",
  "MultiStoreBatch.NoLeakedCrossStoreBatch; src/batch/index.ts:31-48",
  fc.property(
    fc.integer({ min: 1, max: 50 }),
    fc.integer({ min: 51, max: 100 }),
    (v1, v2) => {
      const a = store({ x: 0 });
      const b = store({ y: 0 });
      const seenB = [];
      const unsub = b.subscribe(() => seenB.push(b.y));
      try {
        batch(a, () => {
          a.x = v1;
          beginBatch(b);
          b.y = v1;
          throw new Error("boom");
        });
      } catch {
        // expected
      }
      b.y = v2;
      const gotV2 = seenB[seenB.length - 1] === v2;
      // Clean up leaked batch frame so subsequent runs stay isolated
      while (seenB[seenB.length - 1] !== v2) {
        commitBatch();
        break;
      }
      unsub();
      if (!gotV2) {
        throw new Error(`Store B remained stuck in G.batches after batch(A) threw: seenB=${JSON.stringify(seenB)}, expected ${v2}`);
      }
      return true;
    }
  ),
  32
);

writeFileSync(resultsFile("property-tests.json"), JSON.stringify(report, null, 2));
const passed = report.properties.filter((p) => p.passed).length;
console.log(`\nProperty-based test summary: ${passed}/${report.properties.length} passed, ${report.properties.length - passed} failed (shrunk counterexamples saved to results/property-tests.json).`);
