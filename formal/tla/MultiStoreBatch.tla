---------------------------- MODULE MultiStoreBatch ----------------------------
(*
 * Faithful abstract TLA+ specification of multi-store interaction with the
 * global G.batches stack and per-store batch deferral.
 *
 * Baseline e857da1: clamstew/jods main commit e857da1c60b65a0c162b9392ff926ccb59dcca8e.
 * Current main:    clamstew/jods main commit 795fe5753f573a3cdbe03db1802c6c3251fc431d (jods@7.0.0).
 *
 * Mode = "main" (main @ 795fe5753, jods@7.0.0):
 *   - Batching is scoped per store via G.batches (src/core/store/engine.ts:91-101,
 *     242-269, 334-356) and src/batch/index.ts:11-37.
 *   - CE-1 stays FIXED: nested batch(B, ...) inside batch(A, ...) flushes B and
 *     restores B when B's batch exits; later ordinary writes on B notify normally.
 *     Both NoStuckQuietFlag and AllStoresNotifiedWhenIdle hold on normal exit.
 *   - CE-2 stays FIXED: writes to B inside batch(A, ...) notify B immediately.
 *   - FV-500-1 is now FIXED (PR #559, 90da6a290): when batch(A, fn) throws after
 *     fn called beginBatch(B) on another store B, src/batch/index.ts:31-36 (historical 5.0.0: 39-40)
 *     ("if (failed) while (batches.length > at) close();") unwinds every batch
 *     frame opened at or above 'at', flushing and restoring every unwound store.
 *     NoLeakedCrossStoreBatch holds on main.
 *     Model boundary: ThrowOuterBatch assumes subscriber callbacks triggered by
 *     close() during unwind do not themselves throw (if an inner store's
 *     subscriber throws during unwind, JS stops unwinding at that frame).
 * Mode = "fixed": identical to Mode = "main" at jods@7.0.0 (kept for audit
 *   continuity with the pre-#559 proposed fix).
 * Mode = "main_7c170c46": historical main @ 7c170c466 (jods@5.0.1, before PR #559
 *   90da6a290): batch(A, fn)'s catch/finally only spliced entries matching A
 *   (batches[i] === s) and left B permanently leaked on G.batches (FV-500-1).
 *   Modeled by ThrowOuterBatch(s); violates NoLeakedCrossStoreBatch.
 * Mode = "main_97921d84": historical main @ 97921d84 (jods@3.4.0, before e3965a5f):
 *   per-store write deferral, but inner batch(B, ...) inside batch(A, ...) left
 *   B's STORE_QUIET stuck true (CE-1 partial fix). Kept for comparison.
 * Mode = "main_40597ec": main @ 40597ec (PR #107 merged, before #97): any active
 *   batch deferred writes of every store; kept for comparison.
 * Mode = "main_e857da1": original model. Writes to B inside A.batch() were
 *   dropped (CE-2) and a nested B.batch() neither delivered its write nor left B
 *   writable afterwards (CE-1).
 *
 * Maps to (clamstew/jods @ 795fe5753, jods@7.0.0):
 *   - src/batch/index.ts (begin 8-13, beginBatch 15-17, commitBatch 20-22,
 *       isBatchActive 24-26, batch 31-48, throw-unwind 39-40)
 *   - src/core/store/engine.ts (G.batches/dirty 91-101, wake 242-269,
 *       isOpen/open/later/deliver/close 334-356)
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Stores,
    Vals,
    MaxStackDepth,
    MaxOps,
    Mode        \* "main" (= main @ 795fe5753), "fixed", "main_7c170c46", "main_97921d84", "main_40597ec", or "main_e857da1"

MainF4 == Mode \in {"main", "fixed", "main_7c170c46", "main_97921d84", "main_40597ec"}
PerStoreScoped == Mode \in {"main", "fixed", "main_7c170c46"}

VARIABLES
    val,
    quiet,
    prevQuiet,      \* saved quiet flag when a store's outer batch opens
    touched,        \* stores written while a batch was active
    lastSeen,
    batchStack,
    deferralDepth,
    leaked,         \* stores left leaked on G.batches after another store's batch() threw (FV-500-1)
    ops

vars == <<val, quiet, prevQuiet, touched, lastSeen, batchStack, deferralDepth, leaked, ops>>

Init ==
    /\ val = [s \in Stores |-> 0]
    /\ quiet = [s \in Stores |-> FALSE]
    /\ prevQuiet = [s \in Stores |-> FALSE]
    /\ touched = {}
    /\ lastSeen = [s \in Stores |-> 0]
    /\ batchStack = <<>>
    /\ deferralDepth = 0
    /\ leaked = {}
    /\ ops = 0

IsBatching(s) == \E i \in 1..Len(batchStack) : batchStack[i] = s

StartBatch(s) ==
    /\ ops < MaxOps
    /\ Len(batchStack) < MaxStackDepth
    /\ IF PerStoreScoped THEN
           prevQuiet' = IF ~IsBatching(s) THEN [prevQuiet EXCEPT ![s] = quiet[s]] ELSE prevQuiet
       ELSE
           prevQuiet' = IF Len(batchStack) = 0 THEN [prevQuiet EXCEPT ![s] = quiet[s]] ELSE prevQuiet
    /\ batchStack' = Append(batchStack, s)
    /\ quiet' = [quiet EXCEPT ![s] = TRUE]
    /\ deferralDepth' = IF Len(batchStack) = 0 THEN 1 ELSE deferralDepth
    /\ ops' = ops + 1
    /\ UNCHANGED <<val, lastSeen, touched, leaked>>

Deferred(s) ==
    IF Mode \in {"main", "fixed", "main_7c170c46", "main_97921d84"} THEN IsBatching(s) ELSE Len(batchStack) > 0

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
    /\ UNCHANGED <<quiet, prevQuiet, batchStack, deferralDepth, leaked>>

EndBatch ==
    /\ ops < MaxOps
    /\ Len(batchStack) > 0
    /\ LET s == batchStack[Len(batchStack)]
           newStack == SubSeq(batchStack, 1, Len(batchStack) - 1)
           isGlobalOuter == (Len(batchStack) = 1)
           sStillOnStack == \E i \in 1..Len(newStack) : newStack[i] = s
       IN
       /\ batchStack' = newStack
       /\ IF PerStoreScoped THEN
              IF ~sStillOnStack THEN
                  \* Per-store outer batch exits: flush s and restore s's saved quiet flag.
                  /\ lastSeen' = [t \in Stores |->
                         IF t = s \/ (isGlobalOuter /\ t \in touched) THEN val[t] ELSE lastSeen[t]]
                  /\ quiet' = [quiet EXCEPT ![s] = prevQuiet[s]]
                  /\ deferralDepth' = IF isGlobalOuter THEN 0 ELSE deferralDepth
                  /\ touched' = IF isGlobalOuter THEN {} ELSE touched \ {s}
                  /\ leaked' = leaked \ {s}
              ELSE
                  \* Nested batch on the same store s merges into s's outer batch.
                  UNCHANGED <<lastSeen, quiet, deferralDepth, touched, leaked>>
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
              /\ UNCHANGED leaked
          ELSE
              \* Historical pre-e3965a5f inner batch: merged into parent; its store keeps STORE_QUIET = true.
              UNCHANGED <<lastSeen, quiet, deferralDepth, touched, leaked>>
       /\ ops' = ops + 1
       /\ UNCHANGED <<val, prevQuiet>>

\* FV-500-1: batch(s, fn) at stack position i throws while fn left beginBatch(t)
\* open on another store t # s (src/batch/index.ts:23-37).
\* In Mode = "main_7c170c46" (jods@5.0.0 / 5.0.1, before PR #559), catch/finally
\* only spliced entries matching s, leaving t permanently leaked on G.batches.
\* In Mode = "main" (jods@5.0.2, PR #559 90da6a290) and Mode = "fixed", finally
\* unwinds every frame opened at or above i via while (batches.length > at) close().
ThrowOuterBatch(s) ==
    /\ PerStoreScoped
    /\ ops < MaxOps
    /\ \E i \in 1..(Len(batchStack) - 1) :
           /\ batchStack[i] = s
           /\ \E j \in (i + 1)..Len(batchStack) : batchStack[j] # s
           /\ LET above == { batchStack[j] : j \in (i + 1)..Len(batchStack) }
                  otherAbove == above \ {s}
                  prefix == SubSeq(batchStack, 1, i - 1)
                  suffixNoS == SelectSeq(SubSeq(batchStack, i + 1, Len(batchStack)), LAMBDA x : x # s)
              IN
              IF Mode = "main_7c170c46" THEN
                  LET newStack == prefix \o suffixNoS
                      sStillOnStack == \E k \in 1..Len(newStack) : newStack[k] = s
                  IN
                  /\ batchStack' = newStack
                  /\ IF ~sStillOnStack THEN
                         /\ lastSeen' = [lastSeen EXCEPT ![s] = val[s]]
                         /\ quiet' = [quiet EXCEPT ![s] = prevQuiet[s]]
                         /\ touched' = touched \ {s}
                     ELSE
                         UNCHANGED <<lastSeen, quiet, touched>>
                  /\ deferralDepth' = IF Len(newStack) = 0 THEN 0 ELSE deferralDepth
                  /\ leaked' = leaked \cup otherAbove
              ELSE
                  \* Fixed on main @ 8482c1d9d (jods@5.0.2, PR #559): unwind all frames opened at or above i.
                  LET unwound == above \cup {s}
                      stillOnPrefix(t) == \E k \in 1..Len(prefix) : prefix[k] = t
                      closed == { t \in unwound : ~stillOnPrefix(t) }
                  IN
                  /\ batchStack' = prefix
                  /\ lastSeen' = [t \in Stores |-> IF t \in closed THEN val[t] ELSE lastSeen[t]]
                  /\ quiet' = [t \in Stores |-> IF t \in closed THEN prevQuiet[t] ELSE quiet[t]]
                  /\ touched' = touched \ closed
                  /\ deferralDepth' = IF Len(prefix) = 0 THEN 0 ELSE deferralDepth
                  /\ leaked' = leaked \ closed
    /\ ops' = ops + 1
    /\ UNCHANGED <<val, prevQuiet>>

Next ==
    \/ \E s \in Stores : StartBatch(s)
    \/ \E s \in Stores, v \in Vals : WriteStore(s, v)
    \/ EndBatch
    \/ \E s \in Stores : ThrowOuterBatch(s)

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ val \in [Stores -> Vals]
    /\ quiet \in [Stores -> BOOLEAN]
    /\ lastSeen \in [Stores -> Vals]
    /\ deferralDepth \in 0..1
    /\ leaked \subseteq Stores

NoStuckQuietFlag ==
    (batchStack = <<>>) => (\A s \in Stores : quiet[s] = FALSE)

AllStoresNotifiedWhenIdle ==
    (batchStack = <<>>) => (\A s \in Stores : lastSeen[s] = val[s])

NoLeakedCrossStoreBatch ==
    leaked = {}

=============================================================================
