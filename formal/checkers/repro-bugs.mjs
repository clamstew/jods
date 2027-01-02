// Standalone reproduction suite for TLC counterexamples & past Jods bugs against clamstew/jods main @ 87869954c (jods@6.3.1; earlier baselines de73658a3, f2ed94d8c, 8c4d83ea, 39b5097f, 68e2f9654, e434023bb, 4edf0dba2, c479ad6ff, fea769bcf, 6259ec670, c3bacb887, 8482c1d9d, 6cd65753a, 97921d84, 81a06e9c, 2f11d16d, fc01b76f, a8e0affb, f4c60f9, e857da1)
// Updated per independent-review-1: fixed CE-9 (no hardcoded true), fixed CE-11 (checks missing b=10 update),
// clarified CE-5 (contract/doc mismatch: types.ts promises a JSON-serializable snapshot), CE-7 (documented behavior / doc clarification per docs/docs/batch.md),
// CE-14 (does not reproduce), and added #120 array .length / nested computed replace & #95 new key repros.
import { JODS_INDEX_URL, JODS_BATCH_URL, resultsFile } from "./paths.mjs";
const { store, computed } = await import(JODS_INDEX_URL());
const { batch, beginBatch, commitBatch } = await import(JODS_BATCH_URL());

const results = [];
function test(id, name, fn) {
  try {
    const out = fn();
    results.push({ id, name, ...out });
    console.log(`[${out.reproduced ? "REPRODUCED" : "NOT_REPRO"}] ${id}: ${name}${out.status ? " -- " + out.status : ""}`);
    console.log("   ", out.detail);
  } catch (err) {
    results.push({ id, name, reproduced: false, error: String(err) });
    console.log(`[ERROR] ${id}: ${name} -> ${err}`);
  }
}

// CE-1 (MultiStoreBatch.NoStuckQuietFlag)
// Status on f4c60f9: PARTIALLY FIXED by PR #107. The inner store's batched write is now
// delivered at the outer commit, but subsequent ordinary writes on the inner store are
// still dropped because its STORE_QUIET stays true (batch.ts:144-145). The old predicate
// (seenB.length === 1) only matched the e857da1 symptom and is replaced by a check of
// the subsequent ordinary writes.
test("CE-1", "Nested multi-store batch drops subsequent ordinary writes on inner store (STORE_QUIET stuck true; later batch(storeB, ...) still flushes)", () => {
  const storeA = store({ a: 0 });
  const storeB = store({ b: 0 });
  const seenB = [];
  storeB.subscribe(() => seenB.push(storeB.b));
  batch(storeA, () => {
    batch(storeB, () => {
      storeB.b = 1;
    });
  });
  const afterBatch = [...seenB];
  storeB.b = 2;
  storeB.b = 3;
  const missedOrdinaryWrites = seenB[seenB.length - 1] !== 3;
  batch(storeB, () => { storeB.b = 4; });
  return {
    reproduced: missedOrdinaryWrites,
    status: missedOrdinaryWrites
      ? (afterBatch.includes(1) ? "PARTIALLY FIXED: inner batched write delivered, later ordinary writes still dropped" : "REPRODUCED as on e857da1")
      : "FIXED",
    detail: `seenB after nested batch=${JSON.stringify(afterBatch)}, after subsequent normal writes b=2,b=3: ${JSON.stringify(seenB.slice(0, seenB.length - (seenB[seenB.length-1] === 4 ? 1 : 0)))}, after later batch(storeB, b=4): ${JSON.stringify(seenB)} (expected ...3 before the final batch)`
  };
});

// CE-2 (MultiStoreBatch.AllStoresNotifiedWhenIdle)
test("CE-2", "Write to storeB inside batch(storeA, ...) drops storeB subscriber notification", () => {
  const storeA = store({ a: 0 });
  const storeB = store({ b: 0 });
  const seenB = [];
  storeB.subscribe(() => seenB.push(storeB.b));
  batch(storeA, () => {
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
  batch(s, () => {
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
  batch(s, () => {
    s.x = 10;
    midBatchC1 = s.c1;
  });
  return {
    reproduced: midBatchC1 === 1,
    detail: `initC1=${initC1}, mid-batch after s.x=10: s.c1=${midBatchC1} (expected 11)`
  };
});

// CE-5 (Fixed for subscriber snapshots in PR #199 / jods@3.1.0): snapshotForSubscriber evaluates
// tracked top-level computed() keys in subscribe/onUpdate snapshots; getState() intentionally stays raw.
test("CE-5", "[Fixed for subscriber snapshots in PR #199 / jods@3.1.0] Subscriber snapshot contains raw computed function rather than evaluated number", () => {
  const s = store({ x: 0 });
  s.c1 = computed(() => s.x + 1);
  void s.c1;
  const types = [];
  s.subscribe(() => types.push(typeof s.c1));
  batch(s, () => { s.x = 7; });
  return {
    reproduced: types.every((t) => t === "function"),
    detail: `typeof state.c1 in snapshots=${JSON.stringify(types)} (getState returns raw computed fn; json() evaluates it)`
  };
});

// CE-6 (StoreCore.NoSpuriousEmptyBatchNotify): low-severity real open bug on main @ 97921d84
// On main @ 97921d84 (#94-#101) an empty batch no longer notifies dependency-tracking
// subscribers, but global (snapshot-only) subscribers are still notified, so the
// case is reported as reproduced while any subscriber is notified spuriously.
test("CE-6", "[Fixed in PR #530 / jods@5.0.0] Empty batch(store, () => {}) notifies all subscribers despite zero mutations", () => {
  const s = store({ a: 0, b: 0 });
  let depCalls = 0;
  let globalCalls = 0;
  s.subscribe(() => { void s.a; depCalls++; });
  s.subscribe(() => { globalCalls++; });
  batch(s, () => {});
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
test("CE-7", "[Documented behavior / doc clarification, not a bug] Throwing batch(store, fn) applies pre-throw writes and notifies subscribers before rethrowing", () => {
  const s = store({ a: 0 });
  const seen = [];
  s.subscribe(() => seen.push(s.a));
  let caught = false;
  try {
    batch(s, () => {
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

// CE-8 (StoreCore.NoNotifyInsideBatch): real open bug on main @ 97921d84
test("CE-8", "[Fixed in PR #323 / jods@4.0.0] store.setState() inside batch(store, fn) notifies immediately mid-batch and again at commit", () => {
  const s = store({ a: 0, b: 0 });
  const seen = [];
  s.subscribe(() => seen.push({ a: s.a, b: s.b }));
  let countDuringBatch = 0;
  batch(s, () => {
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
// Status on f4c60f9: FIXED. subscribe_impl wraps the initial call in try/catch/finally
// (subscription.ts:265-298), resets busy, and unsubscribes a subscriber whose initial
// call threw (subscription.ts:300-304). The old check (calls === 1) cannot distinguish
// "unsubscribed after throw" from "busy leaked", so it is kept only as a note; the
// leak is now checked by verifying that currentSubscriber did not leak into later reads.
test("CE-9", "[Fixed in PR #107 / jods@5.0.0] Throwing initial subscribe() leaks currentSubscriber & busy (#95 item 3)", () => {
  const s = store({ a: 0, b: 0 });
  let calls = 0;
  let threwInit = false;
  try {
    s.subscribe(() => {
      calls++;
      void s.a;
      if (calls === 1) throw new Error("init fail");
    });
  } catch {
    threwInit = true;
  }
  // If currentSubscriber leaked, this unrelated read on another store registers the dead tracker.
  const s2 = store({ z: 0 });
  void s2.z;
  // A healthy key-tracking subscriber must still work after the throw.
  const healthy = [];
  s.subscribe(() => { healthy.push(s.a); });
  s.a = 1;
  s.a = 2;
  s2.z = 1;
  const healthyOk = healthy[healthy.length - 1] === 2 && healthy.includes(1);
  const leaked = calls > 1 || !healthyOk;
  return {
    reproduced: leaked,
    status: leaked ? "REPRODUCED" : "FIXED (throwing subscriber unsubscribed; no leak observed)",
    detail: `threwInit=${threwInit}, throwing subscriber calls=${calls}, healthy key-tracking subscriber=${JSON.stringify(healthy)} (healthy receives updates: ${healthyOk})`
  };
});

// CE-10 (StoreCore.LatestStateWhenIdle - skipInitialCall)
test("CE-10", "subscribe(fn, { skipInitialCall: true }) never receives normal proxy set notifications (#84)", () => {
  const s = store({ a: 0 });
  const seen = [];
  s.subscribe(() => seen.push(s.a), { skipInitialCall: true });
  s.a = 1;
  s.a = 2;
  return {
    reproduced: seen.length === 0,
    detail: `after s.a=1, s.a=2 with skipInitialCall:true -> seen=${JSON.stringify(seen)}`
  };
});

// CE-11 (DynamicDeps.ConditionalDepNotifiesAfterBranchFlip - FIXED per independent-review-1!)
test("CE-11", "Conditional dependency read in subscribe() is never tracked after branch flips (#95 item 1)", () => {
  const s = store({ a: 0, b: 0 });
  const seen = [];
  s.subscribe(() => {
    const av = s.a;
    const bv = av === 1 ? s.b : -1;
    seen.push([av, bv]);
  });
  s.a = 1; // branch flips, reads s.b now (note: double-fires on main due to PBT-2)
  s.b = 10; // should notify with [1, 10], but b was not tracked!
  const sawB10 = seen.some(([av, bv]) => av === 1 && bv === 10);
  return {
    reproduced: !sawB10,
    detail: `seen=${JSON.stringify(seen)}, sawB10=${sawB10} (reproduced only if s.b=10 never notified)`
  };
});

// CE-12 (NestedAndNotify.SetStateNotifiesAfterNestedWrite)
test("CE-12", "setState after nested write skips whole-store subscriber due to stale __gen", () => {
  const s = store({ user: { name: "A" }, count: 0 });
  const seen = [];
  s.subscribe(() => seen.push({ name: s.user.name, count: s.count }));
  s.user.name = "B";
  s.count = 1;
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
  s.subscribe(() => {
    seen1.push([s.a, s.b]);
    if (s.a === 1 && s.b === 0) s.b = 1;
  });
  s.subscribe(() => {
    seen2.push([s.a, s.b]);
    if (s.b === 1 && s.a === 1) s.a = 2;
  });
  s.a = 1;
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

// BUG-95-2 (#95 item 2): genuine bug; GitHub issue #95 is closed, but this behavior still reproduces on 97921d84.
test("BUG-95-2", "[Fixed in PR #314 / jods@4.0.0] Subscriber reading a not-yet-present key (s.c) is skipped when that key is added", () => {
  const s = store({ a: 0 });
  const seen = [];
  s.subscribe(() => {
    seen.push({ a: s.a, c: s.c });
  });
  s.c = 42;
  const sawC = seen.some((x) => x.c === 42);
  return {
    reproduced: !sawC,
    detail: `seen=${JSON.stringify(seen)}, sawC=${sawC} (expected notification with c:42)`
  };
});

test("PBT-2", "First proxy write calls key-tracking subscriber twice (#84 / #105)", () => {
  const s = store({ count: 0 });
  const seen = [];
  s.subscribe(() => seen.push(s.count));
  s.count = 1;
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
  const unsub = s.subscribe(() => {
    try { seen.push("VAL:" + s.v); } catch (e) { seen.push("ERR:" + e); }
  });
  s.fail = false;
  unsub();
  return {
    reproduced: seen.length !== 2 || seen[0] !== "ERR:oops" || seen[1] !== "VAL:oops",
    status: seen.length === 2 ? "FIXED" : "OPEN",
    detail: `seen=${JSON.stringify(seen)}, currentV=${JSON.stringify(s.v)} (expected ["ERR:oops","VAL:oops"])`,
  };
});

// FV-500-1 (MultiStoreBatch.NoLeakedCrossStoreBatch; fixed in PR #559 / jods@5.0.2, src/batch/index.ts:31-48)
test("FV-500-1", "[Fixed in PR #559 / jods@5.0.2] Throwing batch(A, fn) after beginBatch(B) leaves store B permanently leaked on G.batches", () => {
  const a = store({ x: 0 });
  const b = store({ y: 0 });
  const seenB = [];
  const unsub = b.subscribe(() => seenB.push(b.y));
  try {
    batch(a, () => {
      a.x = 1;
      beginBatch(b);
      b.y = 1;
      throw new Error("boom");
    });
  } catch {
    // expected
  }
  b.y = 2;
  const leaked = seenB[seenB.length - 1] !== 2;
  // Clean up leaked frame so process state is tidy
  if (leaked) commitBatch();
  unsub();
  return {
    reproduced: leaked,
    status: leaked ? "OPEN" : "FIXED",
    detail: `seenB after throwing batch(A) + ordinary b.y=2: ${JSON.stringify(seenB)} (expected [0, 1, 2] or [0, 2]; leaked=${leaked})`,
  };
});

console.log("\nSummary:", results.filter(r => r.reproduced).length, "of", results.length, "reproduced.");
import { writeFileSync } from "node:fs";
writeFileSync(resultsFile("repro-bugs.json"), JSON.stringify({ commit: "87869954c69813582cca7f749b1e81938f170a9b", reproduced: results.filter(r => r.reproduced).length, total: results.length, results }, null, 2));
