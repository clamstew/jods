---------------------------- MODULE ComputedCore ----------------------------
(*
 * Faithful abstract TLA+ specification of Jods computed values, memoization,
 * dirty propagation, and batch interaction at clamstew/jods main @
 * 7c170c466472da1be4d6cf8150eff4f88c756f2a (jods@5.0.1).
 *
 * Mode = "main"        : main @ 7c170c466 (jods@5.0.1 read-log engine). Computed
 *     values record their reads in c.l via watch() and validate freshness lazily
 *     on read via changed(c) and G.gen (engine.ts:189-194, 638-720), while writes
 *     propagate through tell() (engine.ts:300-322) and batches defer delivery in
 *     G.dirty until deliver(s) (engine.ts:257-265, 332-341).
 *     CE-3 (chained c2 stale after batch commit) and CE-4 (stale mid-batch read)
 *     do not occur. Note: in jods@5.0.0, peek() (engine.ts:181-187) also uses
 *     c.h (engine.ts:696) so thrown vs returned identical primitives are distinct.
 * Mode = "main_e857da1": earlier baseline, where writes inside a batch only set
 *     pendingC1Mark and the commit left chained c2 clean but stale.
 *
 * Maps to (clamstew/jods @ 7c170c466, jods@5.0.1):
 *   - src/computed/index.ts (re-export of computed 1-3)
 *   - src/core/computed-value.ts (COMPUTED_SYMBOL 9, isComputed 30-32)
 *   - src/core/store/engine.ts (watch 105-127, peek 181-187, changed 189-194,
 *       wake 228-266, tell 300-322, deliver 332-341, computed 638-720)
 *   - src/batch/index.ts (batch 31-46)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Vals,
    MaxSteps,
    Mode        \* "main" (= main @ 7c170c466) or "main_e857da1"

MainF4 == Mode = "main"

VARIABLES
    x,
    c1Val,
    c1Dirty,
    c1SubscribedToX,
    c2Val,
    c2Dirty,
    c2SubscribedToC1,
    inBatch,
    pendingC1Mark,
    lastReadC1,
    lastReadC2,
    snapC1,
    snapC2,
    snapX,
    steps

vars == <<x, c1Val, c1Dirty, c1SubscribedToX, c2Val, c2Dirty, c2SubscribedToC1,
          inBatch, pendingC1Mark, lastReadC1, lastReadC2, snapC1, snapC2, snapX, steps>>

ExpectedC1(xv) == xv + 1
ExpectedC2(xv) == (xv + 1) * 2

Init ==
    /\ x = 0
    /\ c1Val = 0
    /\ c1Dirty = TRUE
    /\ c1SubscribedToX = FALSE
    /\ c2Val = 0
    /\ c2Dirty = TRUE
    /\ c2SubscribedToC1 = FALSE
    /\ inBatch = FALSE
    /\ pendingC1Mark = FALSE
    /\ lastReadC1 = -1
    /\ lastReadC2 = -1
    /\ snapC1 = -1
    /\ snapC2 = -1
    /\ snapX = -1
    /\ steps = 0

ReadC1 ==
    /\ steps < MaxSteps
    /\ IF c1Dirty THEN
           /\ c1Val' = ExpectedC1(x)
           /\ c1Dirty' = FALSE
           /\ c1SubscribedToX' = TRUE
           /\ lastReadC1' = ExpectedC1(x)
       ELSE
           /\ lastReadC1' = c1Val
           /\ UNCHANGED <<c1Val, c1Dirty, c1SubscribedToX>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<x, c2Val, c2Dirty, c2SubscribedToC1, inBatch, pendingC1Mark, lastReadC2, snapC1, snapC2, snapX>>

ReadC2 ==
    /\ steps < MaxSteps
    /\ IF c2Dirty THEN
           LET newC1 == IF c1Dirty THEN ExpectedC1(x) ELSE c1Val
               newC2 == newC1 * 2
           IN
           /\ c1Val' = newC1
           /\ c1Dirty' = FALSE
           /\ c1SubscribedToX' = IF c1Dirty THEN TRUE ELSE c1SubscribedToX
           /\ c2Val' = newC2
           /\ c2Dirty' = FALSE
           /\ c2SubscribedToC1' = TRUE
           /\ lastReadC2' = newC2
       ELSE
           /\ lastReadC2' = c2Val
           /\ UNCHANGED <<c1Val, c1Dirty, c1SubscribedToX, c2Val, c2Dirty, c2SubscribedToC1>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<x, inBatch, pendingC1Mark, lastReadC1, snapC1, snapC2, snapX>>

WriteX(v) ==
    /\ steps < MaxSteps
    /\ v # x
    /\ x' = v
    /\ IF ~inBatch \/ MainF4 THEN
           /\ c1Dirty' = IF c1SubscribedToX THEN TRUE ELSE c1Dirty
           /\ c2Dirty' = IF c1SubscribedToX /\ c2SubscribedToC1 THEN TRUE ELSE c2Dirty
           /\ UNCHANGED pendingC1Mark
       ELSE
           /\ pendingC1Mark' = IF c1SubscribedToX THEN TRUE ELSE pendingC1Mark
           /\ UNCHANGED <<c1Dirty, c2Dirty>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<c1Val, c1SubscribedToX, c2Val, c2SubscribedToC1, inBatch,
                   lastReadC1, lastReadC2, snapC1, snapC2, snapX>>

BeginBatch ==
    /\ steps < MaxSteps
    /\ ~inBatch
    /\ inBatch' = TRUE
    /\ steps' = steps + 1
    /\ UNCHANGED <<x, c1Val, c1Dirty, c1SubscribedToX, c2Val, c2Dirty, c2SubscribedToC1,
                   pendingC1Mark, lastReadC1, lastReadC2, snapC1, snapC2, snapX>>

CommitBatch ==
    /\ steps < MaxSteps
    /\ inBatch
    /\ LET s1C1Val == IF c1Dirty THEN ExpectedC1(x) ELSE c1Val
           s1C1Sub == IF c1Dirty THEN TRUE ELSE c1SubscribedToX
           s1C2Val == IF c2Dirty THEN s1C1Val * 2 ELSE c2Val
           s1C2Sub == IF c2Dirty THEN TRUE ELSE c2SubscribedToC1
           afterFlushC1Dirty == IF pendingC1Mark THEN TRUE ELSE FALSE
           afterFlushC2Dirty == FALSE
       IN
       /\ c1Val' = s1C1Val
       /\ c1SubscribedToX' = s1C1Sub
       /\ c2Val' = s1C2Val
       /\ c2SubscribedToC1' = s1C2Sub
       /\ snapC1' = s1C1Val
       /\ snapC2' = s1C2Val
       /\ snapX' = x
       /\ c1Dirty' = afterFlushC1Dirty
       /\ c2Dirty' = afterFlushC2Dirty
       /\ pendingC1Mark' = FALSE
       /\ inBatch' = FALSE
       /\ steps' = steps + 1
       /\ UNCHANGED <<x, lastReadC1, lastReadC2>>

Next ==
    \/ ReadC1
    \/ ReadC2
    \/ \E v \in Vals : WriteX(v)
    \/ BeginBatch
    \/ CommitBatch

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ x \in Vals
    /\ c1Dirty \in BOOLEAN
    /\ c2Dirty \in BOOLEAN
    /\ inBatch \in BOOLEAN

C1FreshOutsideBatch ==
    (~inBatch /\ ~c1Dirty) => (c1Val = ExpectedC1(x))

C2FreshOutsideBatch ==
    (~inBatch /\ ~c2Dirty) => (c2Val = ExpectedC2(x))

C1FreshMidBatch ==
    (~c1Dirty) => (c1Val = ExpectedC1(x))

\* The snapshot delivered by the batch commit must be fresh with respect to the
\* state AT COMMIT TIME (snapX), not with respect to x after later writes.
\* Comparing with the current x made this invariant fail on main for
\* BeginBatch -> CommitBatch -> WriteX, which is not a staleness bug.
BatchSnapshotFresh ==
    (~inBatch /\ snapC1 # -1) => (snapC1 = ExpectedC1(snapX) /\ snapC2 = ExpectedC2(snapX))

=============================================================================
