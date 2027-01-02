// Standalone reproduction suite for TLC counterexamples & past Jods bugs against
// clamstew/jods claude/seven @ c870fd0d60dd7eb44608b08bc0d652a8fa6973e0 (jods@7.0.0; earlier 6.x/5.x/4.x baselines omitted).
// Ported to the 7.0 API: store.subscribe() was removed in 7.0 (aada4959f) in favor of onUpdate(store, fn),
// and ordinary writes outside batch() deliver via microtask; flush() drains queued notifications synchronously.
// CE-10 (subscribe(fn, { skipInitialCall: true })) is retired because that API was removed in aada4959f.
// Exits nonzero if any case throws or if the reproduced/retired sets differ from declared expectations.
import { writeFileSync } from "node:fs";
import { JODS_INDEX_URL, JODS_BATCH_URL, resultsFile } from "./paths.mjs";
const { store, computed, json, onUpdate, flush } = await import(JODS_INDEX_URL());
const { batch, beginBatch, commitBatch } = await import(JODS_BATCH_URL());

const COMMIT = "c870fd0d60dd7eb44608b08bc0d652a8fa6973e0";
const EXPECTED_REPRODUCED = new Set(["CE-7"]);
const EXPECTED_RETIRED = new Set(["CE-10"]);

const results = [];
function test(id, name, fn) {
  try {
    const out = fn();
    results.push({ id, name, ...out });
    console.log(`[${out.reproduced ? "REPRODUCED" : "NOT_REPRO"}] ${id}: ${name}${out.status ? " -- " + out.status : ""}`);
    console.log("   ", out.detail);
  } catch (err) {
    results.push({ id, name, status: "ERROR", error: String((err && err.stack) || err) });
    console.log(`[ERROR] ${id}: ${name} -> ${err}`);
  }
}

function retire(id, name, reason, removingCommit) {
  results.push({ id, name, retired: true, reason, removingCommit });
  console.log(`[RETIRED] ${id}: ${name}`);
  console.log(`    Retired in ${removingCommit}: ${reason}`);
}

// CE-1 (MultiStoreBatch.NoStuckQuietFlag)
test("CE-1", "Nested multi-store batch drops subsequent ordinary writes on inner store (STORE_QUIET stuck true; later batch(...) still flushes)", () => {
  const storeA = store({ a: 0 });
  const storeB = store({ b: 0 });
  const seenB = [];
  onUpdate(storeB, () => seenB.push(storeB.b));
  batch(() => {
    batch(() => {
      storeB.b = 1;
    });
  });
  const afterBatch = [...seenB];
  storeB.b = 2; flush();
  storeB.b = 3; flush();
  const missedOrdinaryWrites = seenB[seenB.length - 1] !== 3;
  batch(() => { storeB.b = 4; });
  return {
    reproduced: missedOrdinaryWrites,
    status: missedOrdinaryWrites
      ? (afterBatch.includes(1) ? "PARTIALLY FIXED: inner batched write delivered, later ordinary writes still dropped" : "REPRODUCED as on e857da1")
      : "FIXED",
    detail: `seenB after nested batch=${JSON.stringify(afterBatch)}, after subsequent normal writes b=2,b=3: ${JSON.stringify(seenB.slice(0, seenB.length - (seenB[seenB.length - 1] === 4 ? 1 : 0)))}, after later batch(b=4): ${JSON.stringify(seenB)} (expected ...3 before the final batch)`
  };
});

// CE-2 (MultiStoreBatch.AllStoresNotifiedWhenIdle)
test("CE-2", "Write to storeB inside batch(...) drops storeB subscriber notification", () => {
  const storeA = store({ a: 0 });
  const storeB = store({ b: 0 });
  const seenB = [];
  onUpdate(storeB, () => seenB.push(storeB.b));
  batch(() => {
    storeA.a = 1;
    storeB.b = 42;
  });
  return {
    reproduced: seenB.length === 1 && seenB[0] === 0 && storeB.b === 42,
    detail: `storeB.b=${storeB.b}, seenB=${JSON.stringify(seenB)} (expected [0, 42])`
  };
});

// CE-3 (ComputedCore.C2FreshOutsideBatch)
test("CE-3", "Chained computed (c2 -> c1 -> x) stays stale after batch commit until outside-batch write", () => {
  const s = store({ x: 0 });
  s.c1 = computed(() => s.x + 1);
  s.c2 = computed(() => s.c1 * 2);
  const initC1 = s.c1;
  const initC2 = s.c2;
  batch(() => {
    s.x = 5;
  });
  const afterC2 = s.c2;
  const afterC1 = s.c1;
  return {
    reproduced: afterC2 === 2 && afterC1 === 6,
    detail: `init=(c1:${initC1}, c2:${initC2}), after batch(x=5): s.c2=${afterC2} (expected 12), s.c1=${afterC1} (expected 6)`
  };
});

// CE-4 (ComputedCore.C1FreshMidBatch)
test("CE-4", "Reading computed mid-batch after writing dependency returns stale cached value (#120 item 1)", () => {
  const s = store({ x: 0 });
  s.c1 = computed(() => s.x + 1);
  const initC1 = s.c1;
  let midBatchC1 = -1;
  batch(() => {
    s.x = 10;
    midBatchC1 = s.c1;
  });
  return {
    reproduced: midBatchC1 === 1,
    detail: `initC1=${initC1}, mid-batch after s.x=10: s.c1=${midBatchC1} (expected 11)`
  };
});

// CE-5 (Fixed for subscriber snapshots in PR #199 / jods@3.1.0; in 7.0 onUpdate reads s.c1 directly and json() evaluates it)
test("CE-5", "[Fixed for subscriber snapshots in PR #199 / jods@3.1.0] Subscriber observation contains raw computed function rather than evaluated number", () => {
  const s = store({ x: 0 });
  s.c1 = computed(() => s.x + 1);
  void s.c1;
  const types = [];
  onUpdate(s, () => types.push(typeof s.c1));
  batch(() => { s.x = 7; });
  const jsonType = typeof json(s).c1;
  return {
    reproduced: types.every((t) => t === "function") || jsonType === "function",
    detail: `typeof s.c1 in onUpdate=${JSON.stringify(types)}, typeof json(s).c1=${jsonType} (expected "number")`
  };
});

// CE-6 (StoreCore.NoSpuriousEmptyBatchNotify)
test("CE-6", "[Fixed in PR #530 / jods@5.0.0] Empty batch(() => {}) notifies all subscribers despite zero mutations", () => {
  const s = store({ a: 0, b: 0 });
  let depCalls = 0;
  let globalCalls = 0;
  onUpdate(s, () => { void s.a; depCalls++; });
  onUpdate(s, () => { globalCalls++; });
  batch(() => {});
  flush();
  return {
    reproduced: depCalls > 1 || globalCalls > 1,
    status: depCalls > 1 && globalCalls > 1
      ? "REPRODUCED: dependency-tracking and global subscribers notified"
      : globalCalls > 1
        ? "PARTIALLY FIXED: dependency-tracking subscriber no longer notified, global subscriber still notified"
        : depCalls > 1
          ? "PARTIALLY FIXED: only dependency-tracking subscriber notified"
          : "FIXED",
    detail: `after empty batch: depCalls=${depCalls}, globalCalls=${globalCalls} (expected 1 each)`
  };
});

// CE-7 (Documented behavior / doc clarification per docs/docs/batch.md; not a bug)
test("CE-7", "[Documented behavior / doc clarification, not a bug] Throwing batch(fn) applies pre-throw writes and notifies subscribers before rethrowing", () => {
  const s = store({ a: 0 });
  const seen = [];
  onUpdate(s, () => seen.push(s.a));
  let caught = false;
  try {
    batch(() => {
      s.a = 99;
      throw new Error("boom");
    });
  } catch {
    caught = true;
  }
  return {
    reproduced: caught && seen.includes(99),
    detail: `caught=${caught}, seen=${JSON.stringify(seen)} (docs/docs/batch.md documents pre-throw writes are applied)`
  };
});

// CE-8 (StoreCore.NoNotifyInsideBatch)
test("CE-8", "[Fixed in PR #323 / jods@4.0.0] Object.assign() inside batch(fn) notifies immediately mid-batch and again at commit", () => {
  const s = store({ a: 0, b: 0 });
  const seen = [];
  onUpdate(s, () => seen.push({ a: s.a, b: s.b }));
  let countDuringBatch = 0;
  batch(() => {
    Object.assign(s, { a: 1 });
    countDuringBatch = seen.length;
    s.b = 2;
  });
  return {
    reproduced: countDuringBatch === 2 && seen.length === 3,
    detail: `countDuringBatch=${countDuringBatch}, total notifications=${seen.length}, seen=${JSON.stringify(seen)}`
  };
});

// CE-9 (DynamicDeps.NoLeakedTrackingAfterThrow)
test("CE-9", "[Fixed in PR #107 / jods@5.0.0] Throwing initial onUpdate() leaks currentSubscriber & busy (#95 item 3)", () => {
  const s = store({ a: 0, b: 0 });
  let calls = 0;
  let threwInit = false;
  try {
    onUpdate(s, () => {
      calls++;
      void s.a;
      if (calls === 1) throw new Error("init fail");
    });
  } catch {
    threwInit = true;
  }
  const s2 = store({ z: 0 });
  void s2.z;
  const healthy = [];
  onUpdate(s, () => { healthy.push(s.a); });
  s.a = 1; flush();
  s.a = 2; flush();
  s2.z = 1; flush();
  const healthyOk = healthy[healthy.length - 1] === 2 && healthy.includes(1);
  const leaked = calls > 1 || !healthyOk;
  return {
    reproduced: leaked,
    status: leaked ? "REPRODUCED" : "FIXED (throwing subscriber unsubscribed; no leak observed)",
    detail: `threwInit=${threwInit}, throwing subscriber calls=${calls}, healthy key-tracking subscriber=${JSON.stringify(healthy)} (healthy receives updates: ${healthyOk})`
  };
});

// CE-10 (StoreCore.LatestStateWhenIdle - skipInitialCall): retired in 7.0
retire(
  "CE-10",
  "subscribe(fn, { skipInitialCall: true }) never receives normal proxy set notifications (#84)",
  "store.subscribe() and { skipInitialCall: true } were removed in 7.0; onUpdate(store, fn) takes no options object",
  "aada4959f"
);

// CE-11 (DynamicDeps.ConditionalDepNotifiesAfterBranchFlip)
test("CE-11", "Conditional dependency read in onUpdate() is never tracked after branch flips (#95 item 1)", () => {
  const s = store({ a: 0, b: 0 });
  const seen = [];
  onUpdate(s, () => {
    const av = s.a;
    const bv = av === 1 ? s.b : -1;
    seen.push([av, bv]);
  });
  s.a = 1; flush();
  s.b = 10; flush();
  const sawB10 = seen.some(([av, bv]) => av === 1 && bv === 10);
  return {
    reproduced: !sawB10,
    detail: `seen=${JSON.stringify(seen)}, sawB10=${sawB10} (reproduced only if s.b=10 never notified)`
  };
});

// CE-12 (NestedAndNotify.SetStateNotifiesAfterNestedWrite)
test("CE-12", "Top-level write after nested write skips whole-store subscriber due to stale __gen", () => {
  const s = store({ user: { name: "A" }, count: 0 });
  const seen = [];
  onUpdate(s, () => seen.push({ name: s.user.name, count: s.count }));
  s.user.name = "B"; flush();
  s.count = 1; flush();
  return {
    reproduced: seen.length < 3 && seen[seen.length - 1].count === 0,
    detail: `seen=${JSON.stringify(seen)} (length ${seen.length}, expected 3 with count:1)`
  };
});

// CE-13 (ComputedEdgeCases.DeleteRefreshesComputed)
test("CE-13", "Deleting a key while a computed depends on it leaves computed stale", () => {
  const s = store({ x: 10 });
  s.c = computed(() => (s.x ?? 0) + 1);
  const before = s.c;
  delete s.x;
  const after = s.c;
  return {
    reproduced: after === 11,
    detail: `before delete s.c=${before}, after delete s.x: s.c=${after} (expected 1)`
  };
});

// CE-14 (Not reproduced - kept for auditability per independent-review-1)
test("CE-14", "[NOT REPRODUCED] Re-entrant write during subscriber notification", () => {
  const s = store({ a: 0, b: 0 });
  const seen1 = [];
  const seen2 = [];
  onUpdate(s, () => {
    seen1.push([s.a, s.b]);
    if (s.a === 1 && s.b === 0) s.b = 1;
  });
  onUpdate(s, () => {
    seen2.push([s.a, s.b]);
    if (s.b === 1 && s.a === 1) s.a = 2;
  });
  s.a = 1; flush();
  return {
    reproduced: seen1[seen1.length - 1][0] !== 2,
    detail: `final store={a:${s.a}, b:${s.b}}, seen1=${JSON.stringify(seen1)} (s1 DOES see a=2; not a bug)`
  };
});

// Additional bug repros added for BUG_COVERAGE (#120 items 2 & 3, #95 item 2, PBT-2)
test("BUG-120-2", "Computed on array .length via saved ref stays stale after push() (#120 item 2)", () => {
  const s = store({ items: [1] });
  const arr = s.items;
  s.len = computed(() => arr.length);
  const before = s.len;
  s.items.push(2);
  const after = s.len;
  return {
    reproduced: before === 1 && after === 1 && s.items.length === 2,
    detail: `before=${before}, after push: s.items.length=${s.items.length}, s.len=${after} (expected 2)`
  };
});

test("BUG-120-3", "Nested property replaced with computed() stays at old plain value (#120 item 3)", () => {
  const s = store({ x: 5, obj: { val: 10 } });
  const before = s.obj.val;
  s.obj.val = computed(() => s.x + 1);
  const after = s.obj.val;
  return {
    reproduced: before === 10 && after === 10,
    detail: `before=${before}, after s.obj.val=computed(()=>s.x+1): s.obj.val=${after} (expected 6)`
  };
});

// BUG-95-2 (#95 item 2)
test("BUG-95-2", "[Fixed in PR #314 / jods@4.0.0] Subscriber reading a not-yet-present key (s.c) is skipped when that key is added", () => {
  const s = store({ a: 0 });
  const seen = [];
  onUpdate(s, () => {
    seen.push({ a: s.a, c: s.c });
  });
  s.c = 42; flush();
  const sawC = seen.some((x) => x.c === 42);
  return {
    reproduced: !sawC,
    detail: `seen=${JSON.stringify(seen)}, sawC=${sawC} (expected notification with c:42)`
  };
});

test("PBT-2", "First proxy write calls key-tracking subscriber twice (#84 / #105)", () => {
  const s = store({ count: 0 });
  const seen = [];
  onUpdate(s, () => seen.push(s.count));
  s.count = 1; flush();
  return {
    reproduced: seen.length === 3 && seen[1] === 1 && seen[2] === 1,
    detail: `seen=${JSON.stringify(seen)} (expected [0, 1])`
  };
});

// FV-500-PEEK (reported during PR #530 audit; fixed before #530 merged in jods@5.0.0)
test("FV-500-PEEK", "[Fixed in PR #530 / jods@5.0.0] peek() conflates thrown vs returned identical primitive from computed()", () => {
  const s = store({
    fail: true,
    v: computed(function () {
      if (this.fail) throw "oops";
      return "oops";
    }),
  });
  const seen = [];
  const unsub = onUpdate(s, () => {
    try { seen.push("VAL:" + s.v); } catch (e) { seen.push("ERR:" + e); }
  });
  s.fail = false; flush();
  unsub();
  return {
    reproduced: seen.length !== 2 || seen[0] !== "ERR:oops" || seen[1] !== "VAL:oops",
    status: seen.length === 2 ? "FIXED" : "OPEN",
    detail: `seen=${JSON.stringify(seen)}, currentV=${JSON.stringify(s.v)} (expected ["ERR:oops","VAL:oops"])`,
  };
});

// FV-500-1 (MultiStoreBatch.NoLeakedCrossStoreBatch; fixed in PR #559 / jods@5.0.2)
test("FV-500-1", "[Fixed in PR #559 / jods@5.0.2] Throwing batch(fn) after beginBatch() leaves store B permanently leaked on G.batches", () => {
  const a = store({ x: 0 });
  const b = store({ y: 0 });
  const seenB = [];
  const unsub = onUpdate(b, () => seenB.push(b.y));
  try {
    batch(() => {
      a.x = 1;
      beginBatch();
      b.y = 1;
      throw new Error("boom");
    });
  } catch {
    // expected
  }
  b.y = 2; flush();
  const leaked = seenB[seenB.length - 1] !== 2;
  if (leaked) commitBatch();
  unsub();
  return {
    reproduced: leaked,
    status: leaked ? "OPEN" : "FIXED",
    detail: `seenB after throwing batch(A) + ordinary b.y=2: ${JSON.stringify(seenB)} (expected [0, 1, 2] or [0, 2]; leaked=${leaked})`,
  };
});

const errors = results.filter((r) => r.status === "ERROR").length;
const retiredIds = new Set(results.filter((r) => r.retired).map((r) => r.id));
const activeTotal = results.length - retiredIds.size;
const reproIds = new Set(results.filter((r) => r.reproduced).map((r) => r.id));
const unexpectedRepro = [...reproIds].filter((id) => !EXPECTED_REPRODUCED.has(id));
const missingRepro = [...EXPECTED_REPRODUCED].filter((id) => !reproIds.has(id));
const unexpectedRetired = [...retiredIds].filter((id) => !EXPECTED_RETIRED.has(id));
const missingRetired = [...EXPECTED_RETIRED].filter((id) => !retiredIds.has(id));

console.log(`\nSummary: ${reproIds.size} of ${activeTotal} active reproduced (${retiredIds.size} retired, ${errors} errors).`);
writeFileSync(
  resultsFile("repro-bugs.json"),
  JSON.stringify(
    {
      commit: COMMIT,
      reproduced: reproIds.size,
      activeTotal,
      retired: retiredIds.size,
      errors,
      total: results.length,
      expectedReproduced: [...EXPECTED_REPRODUCED],
      expectedRetired: [...EXPECTED_RETIRED],
      results,
    },
    null,
    2
  )
);

if (errors > 0 || unexpectedRepro.length > 0 || missingRepro.length > 0 || unexpectedRetired.length > 0 || missingRetired.length > 0) {
  console.error(`repro-bugs mismatch: errors=${errors}, unexpectedRepro=${JSON.stringify(unexpectedRepro)}, missingRepro=${JSON.stringify(missingRepro)}, unexpectedRetired=${JSON.stringify(unexpectedRetired)}, missingRetired=${JSON.stringify(missingRetired)}`);
  process.exitCode = 1;
}
