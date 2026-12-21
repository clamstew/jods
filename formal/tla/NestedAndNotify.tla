-------------------------- MODULE NestedAndNotify --------------------------
(*
 * TLA+ specification covering Jods nested writes, notification multiplicity,
 * STORE_GEN / __gen deduplication, setState after nested write, and batch
 * coalescing.
 *
 * Covers bugs:
 *   - Issue #72 (closed, fixed in PR #79): nested writes did not notify
 *     whole-store subscribers that hadn't read the nested signal.
 *   - Issue #70 (closed, fixed in PR #77): store.batch() did not coalesce
 *     subscriber notifications (notified on every write inside batch).
 *   - CE-12 (open on main e857da1, fixed in PR #94/#107): setState() after
 *     a nested write skips whole-store subscriber because bumpStoreGen runs
 *     after setState notifies while nested write stamped subGen = storeGen.
 *   - PBT-2 / #84 / #105 (open on main e857da1, fixed in PR #97/#107):
 *     first proxy write notifies key-tracking subscriber twice because
 *     trackingCallback runs via signal + notifySubscribersForProxySet while
 *     gen === 0 skips __gen dedupe.
 *
 * Status at main @ cdc267c0b12572804d3ed07bcee4762b800dd62e (jods@3.3.0): CE-12 and PBT-2 are
 * fixed (PR #107). Limit: CommitBatch of an empty batch does not notify in this
 * model, but JS notifies on an empty batch (CE-6, modelled in StoreCore). No
 * property of this module depends on empty batches.
 *
 * Maps to (clamstew/jods @ 3587633538d549b40d3f9970a4b589090f945583):
 *   - src/core/store/proxy.ts (nested set 222-260)
 *   - src/core/store/subscription.ts (trackingCallback __gen dedupe 199-203,
 *       which also requires STORE_SNAP and !__fxn; notifySubscribersForProxySet
 *       347-453)
 *   - src/core/store/state.ts (setState_impl 106-194, bumpStoreGen 151-153 before notify; PR #221 / #218)
 *   - src/core/store/store-meta.ts (STORE_GEN, bumpStoreGen)
 *   - src/batch/index.ts (batch, flushOuterBatchNotifications)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Vals,       \* e.g. {0, 1, 2}
    Mode,       \* "pre_77", "pre_79", "main_e857da1", "main" (= main @ 35876335), "fixed"
    MaxSteps    \* e.g. 5

VARIABLES
    count,              \* top-level key s.count
    nestedName,         \* nested key s.user.name
    storeGen,           \* STORE_GEN counter
    inBatch,            \* whether inside batch(store, ...)
    batchDirty,         \* whether any write occurred in current batch
    batchWriteCount,    \* number of writes in current batch
    batchNotifyCount,   \* notifications delivered during current batch
    \* Whole-store subscriber (reads snapshot, did not read nested signal)
    globalGen,          \* __gen stamp on global subscriber
    globalSeenCount,    \* last count seen by global subscriber
    globalSeenNested,   \* last nestedName seen by global subscriber
    globalLastNotifies, \* multiplicity of notifications to global sub in last step
    \* Key-tracking subscriber (read s.count during subscribe)
    keyGen,             \* __gen stamp on key-tracking subscriber
    keySeenCount,       \* last count seen by key-tracking subscriber
    keyLastNotifies,    \* multiplicity of notifications to key sub in last step
    lastAction,         \* label of last action for diagnostic clarity
    steps

vars == <<count, nestedName, storeGen, inBatch, batchDirty, batchWriteCount,
          batchNotifyCount, globalGen, globalSeenCount, globalSeenNested,
          globalLastNotifies, keyGen, keySeenCount, keyLastNotifies,
          lastAction, steps>>

Init ==
    /\ count = 0
    /\ nestedName = 0
    /\ storeGen = 0
    /\ inBatch = FALSE
    /\ batchDirty = FALSE
    /\ batchWriteCount = 0
    /\ batchNotifyCount = 0
    /\ globalGen = -1
    /\ globalSeenCount = 0
    /\ globalSeenNested = 0
    /\ globalLastNotifies = 0
    /\ keyGen = -1
    /\ keySeenCount = 0
    /\ keyLastNotifies = 0
    /\ lastAction = "Init"
    /\ steps = 0

\* Direct proxy write: s.count = v
ProxyWriteCount(v) ==
    /\ steps < MaxSteps
    /\ v # count
    /\ count' = v
    /\ IF inBatch THEN
           IF Mode = "pre_77" THEN
               \* Pre-#77 bug: batch did not coalesce; notified on every write
               /\ storeGen' = storeGen + 1
               /\ globalGen' = storeGen + 1
               /\ globalSeenCount' = v
               /\ globalSeenNested' = nestedName
               /\ globalLastNotifies' = 1
               /\ keyGen' = storeGen + 1
               /\ keySeenCount' = v
               /\ keyLastNotifies' = 1
               /\ batchDirty' = TRUE
               /\ batchWriteCount' = batchWriteCount + 1
               /\ batchNotifyCount' = batchNotifyCount + 1
           ELSE
               \* Coalesced: defer notifications until commit
               /\ batchDirty' = TRUE
               /\ batchWriteCount' = batchWriteCount + 1
               /\ globalLastNotifies' = 0
               /\ keyLastNotifies' = 0
               /\ UNCHANGED <<storeGen, batchNotifyCount, globalGen, globalSeenCount,
                              globalSeenNested, keyGen, keySeenCount>>
       ELSE
           \* Outside batch:
           \* In main_e857da1 (and pre_77/pre_79), when storeGen = 0, signal write
           \* fires trackingCallback with gen=0 (skipping __gen dedupe) AND
           \* notifySubscribersForProxySet fires it again after bumpStoreGen -> 2 notifies!
           LET doubleFire == (Mode \notin {"fixed", "main"}) /\ (storeGen = 0)
               nextGen == storeGen + 1
           IN
           /\ storeGen' = nextGen
           /\ globalGen' = nextGen
           /\ globalSeenCount' = v
           /\ globalSeenNested' = nestedName
           /\ globalLastNotifies' = 1
           /\ keyGen' = nextGen
           /\ keySeenCount' = v
           /\ keyLastNotifies' = IF doubleFire THEN 2 ELSE 1
           /\ UNCHANGED <<batchDirty, batchWriteCount, batchNotifyCount>>
    /\ lastAction' = "ProxyWriteCount"
    /\ steps' = steps + 1
    /\ UNCHANGED <<nestedName, inBatch>>

\* Nested property write: s.user.name = v
NestedWrite(v) ==
    /\ steps < MaxSteps
    /\ v # nestedName
    /\ ~inBatch
    /\ nestedName' = v
    /\ IF Mode = "pre_79" THEN
           \* Pre-#79 (#72) bug: nested write only fired nested signal, NOT whole-store sub
           /\ globalLastNotifies' = 0
           /\ keyLastNotifies' = 0
           /\ UNCHANGED <<storeGen, globalGen, globalSeenCount, globalSeenNested,
                          keyGen, keySeenCount>>
       ELSE
           \* #79 fix: bubbles notify to whole-store subscriber, stamping globalGen = storeGen
           \* Note: on main_e857da1, nested write bumps storeGen and stamps globalGen = nextGen
           LET nextGen == storeGen + 1
           IN
           /\ storeGen' = nextGen
           /\ globalGen' = nextGen
           /\ globalSeenCount' = count
           /\ globalSeenNested' = v
           /\ globalLastNotifies' = 1
           /\ keyLastNotifies' = 0
           /\ UNCHANGED <<keyGen, keySeenCount>>
    /\ lastAction' = "NestedWrite"
    /\ steps' = steps + 1
    /\ UNCHANGED <<count, inBatch, batchDirty, batchWriteCount, batchNotifyCount>>

\* store.setState({ count: v }) outside batch
SetStateCount(v) ==
    /\ steps < MaxSteps
    /\ v # count
    /\ ~inBatch
    /\ count' = v
    /\ IF Mode \in {"main_e857da1", "pre_77", "pre_79"} THEN
           \* CE-12 bug: setState notifies BEFORE bumping storeGen!
           \* If globalGen == storeGen (and storeGen > 0), __gen dedupe skips globalSub!
           LET skipped == (globalGen = storeGen) /\ (storeGen > 0)
               nextGen == storeGen + 1
           IN
           /\ storeGen' = nextGen
           /\ IF skipped THEN
                  /\ globalLastNotifies' = 0
                  /\ UNCHANGED <<globalGen, globalSeenCount, globalSeenNested>>
              ELSE
                  /\ globalGen' = storeGen
                  /\ globalSeenCount' = v
                  /\ globalSeenNested' = nestedName
                  /\ globalLastNotifies' = 1
           /\ keyGen' = storeGen
           /\ keySeenCount' = v
           /\ keyLastNotifies' = 1
       ELSE
           \* Fixed (#94/#107): bump storeGen BEFORE notifying (or route through batch)
           LET nextGen == storeGen + 1
           IN
           /\ storeGen' = nextGen
           /\ globalGen' = nextGen
           /\ globalSeenCount' = v
           /\ globalSeenNested' = nestedName
           /\ globalLastNotifies' = 1
           /\ keyGen' = nextGen
           /\ keySeenCount' = v
           /\ keyLastNotifies' = 1
    /\ lastAction' = "SetStateCount"
    /\ steps' = steps + 1
    /\ UNCHANGED <<nestedName, inBatch, batchDirty, batchWriteCount, batchNotifyCount>>

BeginBatch ==
    /\ steps < MaxSteps
    /\ ~inBatch
    /\ inBatch' = TRUE
    /\ batchDirty' = FALSE
    /\ batchWriteCount' = 0
    /\ batchNotifyCount' = 0
    /\ globalLastNotifies' = 0
    /\ keyLastNotifies' = 0
    /\ lastAction' = "BeginBatch"
    /\ steps' = steps + 1
    /\ UNCHANGED <<count, nestedName, storeGen, globalGen, globalSeenCount,
                   globalSeenNested, keyGen, keySeenCount>>

CommitBatch ==
    /\ steps < MaxSteps
    /\ inBatch
    /\ inBatch' = FALSE
    /\ IF Mode = "pre_77" THEN
           \* Pre-#77 already notified on every write; commit does no extra coalescing
           /\ globalLastNotifies' = 0
           /\ keyLastNotifies' = 0
           /\ UNCHANGED <<storeGen, globalGen, globalSeenCount, globalSeenNested,
                          keyGen, keySeenCount, batchDirty, batchWriteCount, batchNotifyCount>>
       ELSE
           LET nextGen == storeGen + 1
           IN
           /\ IF batchDirty THEN
                  /\ storeGen' = nextGen
                  /\ globalGen' = nextGen
                  /\ globalSeenCount' = count
                  /\ globalSeenNested' = nestedName
                  /\ globalLastNotifies' = 1
                  /\ keyGen' = nextGen
                  /\ keySeenCount' = count
                  /\ keyLastNotifies' = 1
                  /\ batchNotifyCount' = batchNotifyCount + 1
              ELSE
                  /\ globalLastNotifies' = 0
                  /\ keyLastNotifies' = 0
                  /\ UNCHANGED <<storeGen, globalGen, globalSeenCount, globalSeenNested,
                                 keyGen, keySeenCount, batchNotifyCount>>
           /\ UNCHANGED <<batchDirty, batchWriteCount>>
    /\ lastAction' = "CommitBatch"
    /\ steps' = steps + 1
    /\ UNCHANGED <<count, nestedName>>

Next ==
    \/ \E v \in Vals : ProxyWriteCount(v)
    \/ \E v \in Vals : NestedWrite(v)
    \/ \E v \in Vals : SetStateCount(v)
    \/ BeginBatch
    \/ CommitBatch

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ count \in Vals
    /\ nestedName \in Vals
    /\ inBatch \in BOOLEAN
    /\ globalLastNotifies \in {0, 1, 2}
    /\ keyLastNotifies \in {0, 1, 2}

\* #72: Whole-store subscriber must see latest nestedName when outside a batch
WholeStoreNotifiedOnNestedWrite ==
    (~inBatch) => (globalSeenNested = nestedName)

\* CE-12: Whole-store subscriber must see latest count after setState (even after nested write)
SetStateNotifiesAfterNestedWrite ==
    (~inBatch) => (globalSeenCount = count)

\* PBT-2 / #84 / #105: A single write must notify each subscriber at most once
AtMostOneNotifyPerWrite ==
    (globalLastNotifies <= 1) /\ (keyLastNotifies <= 1)

\* #70: A batch with >= 1 writes must deliver at most 1 notification total
BatchCoalescesToSingleNotify ==
    (~inBatch /\ batchWriteCount >= 1) => (batchNotifyCount = 1)
=============================================================================
