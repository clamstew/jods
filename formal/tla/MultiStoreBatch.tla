---------------------------- MODULE MultiStoreBatch ----------------------------
(*
 * Faithful abstract TLA+ specification of multi-store interaction with the
 * global batchStack and per-store batch frames.
 *
 * Baseline e857da1: clamstew/jods main commit e857da1c60b65a0c162b9392ff926ccb59dcca8e.
 * Current main:    clamstew/jods main commit 9ebb87513679ca3db7c1401221b523697d392171 (jods@4.10.0).
 *
 * Mode = "main" (main @ 9ebb87513, jods@4.10.0; after commits e3965a5f and 19e47849):
 *   - Batching is scoped per store: isOuterBatch = !frameFor(context)
 *     (src/batch/index.ts:195, 229, 241). Each store saves its own prevQuiet
 *     when its own outer batch opens and restores it when its own outer batch
 *     closes, even if another store's batch is still on batchStack.
 *   - CE-1 FIXED: nested batch(B, ...) inside batch(A, ...) flushes B and
 *     restores B's STORE_QUIET when B's batch exits; later ordinary writes on B
 *     notify normally. Both NoStuckQuietFlag and AllStoresNotifiedWhenIdle hold.
 *   - CE-2 stays fixed: writes to B inside batch(A, ...) notify B immediately.
 * Mode = "main_97921d84": historical main @ 97921d84 (jods@3.4.0, before e3965a5f):
 *   per-store write deferral, but inner batch(B, ...) inside batch(A, ...) left
 *   B's STORE_QUIET stuck true (CE-1 partial fix). Kept for comparison.
 * Mode = "main_40597ec": main @ 40597ec (PR #107 merged, before #97): any active
 *   batch deferred writes of every store; kept for comparison.
 * Mode = "main_e857da1": original model. Writes to B inside A.batch() were
 *   dropped (CE-2) and a nested B.batch() neither delivered its write nor left B
 *   writable afterwards (CE-1).
 *
 * Maps to:
 *   - src/core/batch-hook.ts (global batchStack 19-21, isBatchActive 28-30)
 *   - src/batch/index.ts (
 *       batch 191-225, beginBatch 228-235, commitBatch 237-252)
 *   - src/core/store/signal.ts (holdReaders / deferral)
 *   - src/core/store/traps/set.ts (setTrap 12-49)
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Stores,
    Vals,
    MaxStackDepth,
    MaxOps,
    Mode        \* "main" (= main @ 9ebb87513), "main_97921d84", "main_40597ec", or "main_e857da1"

MainF4 == Mode \in {"main", "main_97921d84", "main_40597ec"}

VARIABLES
    val,
    quiet,
    prevQuiet,      \* STORE_QUIET saved when a store's outer batch opens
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

IsBatching(s) == \E i \in 1..Len(batchStack) : batchStack[i] = s

StartBatch(s) ==
    /\ ops < MaxOps
    /\ Len(batchStack) < MaxStackDepth
    /\ IF Mode = "main" THEN
           prevQuiet' = IF ~IsBatching(s) THEN [prevQuiet EXCEPT ![s] = quiet[s]] ELSE prevQuiet
       ELSE
           prevQuiet' = IF Len(batchStack) = 0 THEN [prevQuiet EXCEPT ![s] = quiet[s]] ELSE prevQuiet
    /\ batchStack' = Append(batchStack, s)
    /\ quiet' = [quiet EXCEPT ![s] = TRUE]
    /\ deferralDepth' = IF Len(batchStack) = 0 THEN 1 ELSE deferralDepth
    /\ ops' = ops + 1
    /\ UNCHANGED <<val, lastSeen, touched>>

Deferred(s) ==
    IF Mode \in {"main", "main_97921d84"} THEN IsBatching(s) ELSE Len(batchStack) > 0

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
           newStack == SubSeq(batchStack, 1, Len(batchStack) - 1)
           isGlobalOuter == (Len(batchStack) = 1)
           sStillOnStack == \E i \in 1..Len(newStack) : newStack[i] = s
       IN
       /\ batchStack' = newStack
       /\ IF Mode = "main" THEN
              IF ~sStillOnStack THEN
                  \* Per-store outer batch exits: flush s and restore s's saved quiet flag.
                  /\ lastSeen' = [t \in Stores |->
                         IF t = s \/ (isGlobalOuter /\ t \in touched) THEN val[t] ELSE lastSeen[t]]
                  /\ quiet' = [quiet EXCEPT ![s] = prevQuiet[s]]
                  /\ deferralDepth' = IF isGlobalOuter THEN 0 ELSE deferralDepth
                  /\ touched' = IF isGlobalOuter THEN {} ELSE touched \ {s}
              ELSE
                  \* Nested batch on the same store s merges into s's outer batch.
                  UNCHANGED <<lastSeen, quiet, deferralDepth, touched>>
          ELSE IF isGlobalOuter THEN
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
              \* Historical pre-e3965a5f inner batch: merged into parent; its store keeps STORE_QUIET = true.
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
