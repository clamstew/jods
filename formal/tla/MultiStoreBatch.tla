---------------------------- MODULE MultiStoreBatch ----------------------------
(*
 * Faithful abstract TLA+ specification of multi-store interaction with the
 * global batchStack and global notificationDeferralDepth.
 *
 * Baseline e857da1: clamstew/jods main commit e857da1c60b65a0c162b9392ff926ccb59dcca8e.
 * Current main:    clamstew/jods main commit 2f11d16d62d97d2af04785121cff5cc45ccfeb20 (jods@3.1.1).
 *                  (after the #94-#101 performance stack)
 *
 * Mode = "main" (main @ 2f11d16d; after PR #107 and the #94-#101 stack, PR #97):
 *   - writes are deferred only while the written store itself is batching
 *     (isBatchingStore, src/core/batch-hook.ts:31-33), so a write to B inside batch(A, ...) notifies
 *     B immediately instead of at the outer commit. CE-2 stays fixed.
 *   - CE-2 (fixed since PR #107): a write to store B inside batch(A, ...) queues B's trackers
 *     (set.ts queueStoreTrackersForKey, subscription.ts:446-450) and the outer
 *     flush runs them (signal.ts flushDeferredSignalNotifications), so B is notified.
 *   - CE-1 partially fixed: batch(B, ...) nested inside batch(A, ...) now delivers B's
 *     batched write at the outer commit, BUT the inner batch(B, ...) sets B's
 *     STORE_QUIET = true (src/batch/index.ts:179) and, because it is not the outer
 *     batch, never restores it (src/batch/index.ts:207 only restores on the outer
 *     batch). Later ordinary writes on B see STORE_QUIET and skip notification
 *     (subscription.ts:346). A later batch(B, ...) notifies at its commit
 *     (applyBatchedChanges sets quiet false before flushing, src/batch/index.ts:150-151)
 *     and then restores the saved quiet value, which is still true, so B stays
 *     stuck for ordinary writes.
 * Mode = "main_40597ec": main @ 40597ec (PR #107 merged, before #97): any active
 *   batch deferred writes of every store; kept for comparison.
 * Mode = "main_e857da1": original model. Writes to B inside A.batch() were
 *   dropped (CE-2) and a nested B.batch() neither delivered its write nor left B
 *   writable afterwards (CE-1).
 *
 * Maps to:
 *   - src/core/batch-hook.ts (global batchStack 18-20, isBatchingStore 31-33) +
 *   - src/batch/index.ts (
 *       batch 162-219, beginBatch 225-238, commitBatch 241-264,
 *       applyBatchedChanges 130-155)
 *   - src/core/store/signal.ts (global signalDeferral.d lines 19-25)
 *   - src/core/store/traps/set.ts (isBatchingStore(sc) line 25, queueStoreTrackersForKey 92)
 *
 * Property note: on main @ 35876335, AllStoresNotifiedWhenIdle fails because of
 * the remaining CE-1 stuck-quiet behaviour (counterexample StartBatch(B) inside
 * StartBatch(A), then WriteStore(A)), NOT because of CE-2, which PR #107 fixed.
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Stores,
    Vals,
    MaxStackDepth,
    MaxOps,
    Mode        \* "main" (= main @ 35876335), "main_40597ec" (historical), or "main_e857da1"

MainF4 == Mode \in {"main", "main_40597ec"}

VARIABLES
    val,
    quiet,
    prevQuiet,      \* STORE_QUIET saved by the outer batch (prevQuiet / STORE_QUIET0)
    touched,        \* stores written while a batch was active (deferred peer writes)
    lastSeen,
    batchStack,
    deferralDepth,
    ops

vars == <<val, quiet, prevQuiet, touched, lastSeen, batchStack, deferralDepth, ops>>

Init ==
    /\ val = [s \in Stores |-> 0]
    /\ quiet = [s \in Stores |-> FALSE]
    /\ prevQuiet = [s \in Stores |-> FALSE]
    /\ touched = {}
    /\ lastSeen = [s \in Stores |-> 0]
    /\ batchStack = <<>>
    /\ deferralDepth = 0
    /\ ops = 0

StartBatch(s) ==
    /\ ops < MaxOps
    /\ Len(batchStack) < MaxStackDepth
    /\ prevQuiet' = IF Len(batchStack) = 0 THEN [prevQuiet EXCEPT ![s] = quiet[s]] ELSE prevQuiet
    /\ batchStack' = Append(batchStack, s)
    /\ quiet' = [quiet EXCEPT ![s] = TRUE]
    /\ deferralDepth' = IF Len(batchStack) = 0 THEN 1 ELSE deferralDepth
    /\ ops' = ops + 1
    /\ UNCHANGED <<val, lastSeen, touched>>

\* Since the #94-#101 stack (PR #97), batching is scoped per store:
\* isBatchingStore(sc) (src/core/batch-hook.ts:31-33) is true only while a batch owned by THIS
\* store is on the global batchStack. A write to store s is deferred only while s
\* itself is batching; a write to B while only A is batching notifies B
\* immediately (unless B's STORE_QUIET is stuck from CE-1). Modes before a2af28f
\* deferred every write while any batch was on the global stack.
IsBatching(s) == \E i \in 1..Len(batchStack) : batchStack[i] = s

Deferred(s) ==
    IF Mode = "main" THEN IsBatching(s) ELSE Len(batchStack) > 0

WriteStore(s, v) ==
    /\ ops < MaxOps
    /\ val[s] # v
    /\ val' = [val EXCEPT ![s] = v]
    /\ touched' = IF Deferred(s) THEN touched \cup {s} ELSE touched
    /\ IF ~Deferred(s) /\ ~quiet[s] THEN
           lastSeen' = [lastSeen EXCEPT ![s] = v]
       ELSE
           UNCHANGED lastSeen
    /\ ops' = ops + 1
    /\ UNCHANGED <<quiet, prevQuiet, batchStack, deferralDepth>>

EndBatch ==
    /\ ops < MaxOps
    /\ Len(batchStack) > 0
    /\ LET s == batchStack[Len(batchStack)]
           isOuter == (Len(batchStack) = 1)
       IN
       /\ batchStack' = SubSeq(batchStack, 1, Len(batchStack) - 1)
       /\ IF isOuter THEN
              /\ IF MainF4 THEN
                     \* Outer commit flushes deferred callbacks of every store touched
                     \* during the batch, and notifies the owner store.
                     /\ lastSeen' = [t \in Stores |-> IF t = s \/ t \in touched THEN val[t] ELSE lastSeen[t]]
                     /\ quiet' = [quiet EXCEPT ![s] = prevQuiet[s]]
                 ELSE
                     /\ lastSeen' = [lastSeen EXCEPT ![s] = val[s]]
                     /\ quiet' = [quiet EXCEPT ![s] = FALSE]
              /\ deferralDepth' = 0
              /\ touched' = {}
          ELSE
              \* Inner batch: merged into parent; its store keeps STORE_QUIET = true.
              UNCHANGED <<lastSeen, quiet, deferralDepth, touched>>
       /\ ops' = ops + 1
       /\ UNCHANGED <<val, prevQuiet>>

Next ==
    \/ \E s \in Stores : StartBatch(s)
    \/ \E s \in Stores, v \in Vals : WriteStore(s, v)
    \/ EndBatch

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ val \in [Stores -> Vals]
    /\ quiet \in [Stores -> BOOLEAN]
    /\ lastSeen \in [Stores -> Vals]
    /\ deferralDepth \in 0..1

NoStuckQuietFlag ==
    (batchStack = <<>>) => (\A s \in Stores : quiet[s] = FALSE)

AllStoresNotifiedWhenIdle ==
    (batchStack = <<>>) => (\A s \in Stores : lastSeen[s] = val[s])

=============================================================================
