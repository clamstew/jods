------------------------- MODULE ComputedEdgeCases -------------------------
(*
 * TLA+ specification covering computed-value edge cases.
 *
 * Status at clamstew/jods main @ c3bacb887c5485382e80e9b8fe55988270ef109b (jods@5.0.3):
 *   - Issue #120 item 2 (BUG-120-2): FIXED. Array mutators call wake() on the
 *     array Node (engine.ts:471-482, 539), so "const arr = s.items; computed(() => arr.length)"
 *     is fresh after push.
 *   - Issue #120 item 3 (BUG-120-3): FIXED. Replacing a nested plain property
 *     with computed() (s.obj.val = computed(...)) wraps and wakes on Node set
 *     (engine.ts:492-514), so readers see the evaluated computed value.
 *   - CE-13: FIXED. Deleting a key calls wake() on the Node (engine.ts:515-527);
 *     because read-log watchers compare via peek() without per-key signal deletion,
 *     computed values refresh immediately and re-adding the key notifies.
 *
 * Mode = "main"          : main @ c3bacb887 (jods@5.0.3): all three fixed
 * Mode = "main_f4c60f9"  : main @ f4c60f9 (after PR #107, before PR #121):
 *                          #120 items 2 and 3 open, CE-13 fixed
 * Mode = "main_e857da1"  : earlier baseline e857da1 (all three open)
 * Mode = "fixed_pr121"   : PR #121 as originally proposed (fixes #120 item 2 only)
 * Mode = "fixed_all"     : hypothetical fix of all three
 *
 * Maps to (clamstew/jods @ c3bacb887, jods@5.0.3):
 *   - src/core/store/engine.ts (wake 228-266, Node proxy get/set/deleteProperty
 *       and array mutators 438-539, computed 638-720)
 *   - src/computed/index.ts (computed re-export 1-3)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Mode,       \* "main_e857da1", "main_f4c60f9", "main" (= main @ c3bacb887), "fixed_pr121", or "fixed_all"
    MaxSteps    \* e.g. 5

VARIABLES
    \* Part A: array length computed cLen = computed(() => arr.length)
    arrLen,
    cLenVal,
    cLenDirty,
    cLenPrimed,
    \* Part B: nested property s.obj.val replaced with computed(() => x + 1)
    x,
    xExists,
    nestedIsComputed,
    nestedSignalVal,    \* what readers get from s.obj.val
    \* Part C: computed cDel = computed(() => (xExists ? x : 0) + 1)
    cDelVal,
    cDelDirty,
    cDelPrimed,
    steps

vars == <<arrLen, cLenVal, cLenDirty, cLenPrimed, x, xExists,
          nestedIsComputed, nestedSignalVal, cDelVal, cDelDirty, cDelPrimed, steps>>

ExpectedCDel == (IF xExists THEN x ELSE 0) + 1
ExpectedNestedVal == IF nestedIsComputed THEN (IF xExists THEN x ELSE 0) + 1 ELSE 10

Init ==
    /\ arrLen = 1
    /\ cLenVal = 1
    /\ cLenDirty = TRUE
    /\ cLenPrimed = FALSE
    /\ x = 5
    /\ xExists = TRUE
    /\ nestedIsComputed = FALSE
    /\ nestedSignalVal = 10
    /\ cDelVal = 6
    /\ cDelDirty = TRUE
    /\ cDelPrimed = FALSE
    /\ steps = 0

\* Read cLen (primes memoized cache)
ReadCLen ==
    /\ steps < MaxSteps
    /\ IF cLenDirty THEN
           /\ cLenVal' = arrLen
           /\ cLenDirty' = FALSE
           /\ cLenPrimed' = TRUE
       ELSE
           UNCHANGED <<cLenVal, cLenDirty, cLenPrimed>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<arrLen, x, xExists, nestedIsComputed, nestedSignalVal,
                   cDelVal, cDelDirty, cDelPrimed>>

\* Array mutator: arr.push(item) increments arrLen
ArrayPush ==
    /\ steps < MaxSteps
    /\ arrLen < 3
    /\ arrLen' = arrLen + 1
    /\ IF Mode \in {"main_e857da1", "main_f4c60f9"} THEN
           \* #120 item 2 bug: array mutators do NOT update observed length signal
           UNCHANGED cLenDirty
       ELSE
           \* PR #121 fix: refreshes length signal -> marks cLen dirty
           cLenDirty' = IF cLenPrimed THEN TRUE ELSE cLenDirty
    /\ steps' = steps + 1
    /\ UNCHANGED <<cLenVal, cLenPrimed, x, xExists, nestedIsComputed, nestedSignalVal,
                   cDelVal, cDelDirty, cDelPrimed>>

\* Replace nested plain property with computed: s.obj.val = computed(() => x + 1)
ReplaceNestedWithComputed ==
    /\ steps < MaxSteps
    /\ ~nestedIsComputed
    /\ nestedIsComputed' = TRUE
    /\ IF Mode \in {"main_e857da1", "main_f4c60f9"} THEN
           \* #120 item 3 bug: registers definition but leaves nested signal at old plain value (10)
           UNCHANGED nestedSignalVal
       ELSE
           \* PR #121 fix: writes computed to nested signal so readers evaluate fresh value
           nestedSignalVal' = (IF xExists THEN x ELSE 0) + 1
    /\ steps' = steps + 1
    /\ UNCHANGED <<arrLen, cLenVal, cLenDirty, cLenPrimed, x, xExists,
                   cDelVal, cDelDirty, cDelPrimed>>

\* Read cDel (primes memoized cache)
ReadCDel ==
    /\ steps < MaxSteps
    /\ IF cDelDirty THEN
           /\ cDelVal' = ExpectedCDel
           /\ cDelDirty' = FALSE
           /\ cDelPrimed' = TRUE
       ELSE
           UNCHANGED <<cDelVal, cDelDirty, cDelPrimed>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<arrLen, cLenVal, cLenDirty, cLenPrimed, x, xExists,
                   nestedIsComputed, nestedSignalVal>>

\* Delete s.x
DeleteX ==
    /\ steps < MaxSteps
    /\ xExists
    /\ xExists' = FALSE
    /\ IF Mode \in {"fixed_all", "main", "main_f4c60f9"} THEN
           \* Fix (also landed on main by f4c60f9 via PR #107): deletePropertyTrap marks dependent computeds dirty
           /\ cDelDirty' = IF cDelPrimed THEN TRUE ELSE cDelDirty
           /\ nestedSignalVal' = IF nestedIsComputed THEN 1 ELSE nestedSignalVal
       ELSE
           \* CE-13 bug (present on main_e857da1 AND fixed_pr121): delete does NOT mark cDel dirty
           UNCHANGED <<cDelDirty, nestedSignalVal>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<arrLen, cLenVal, cLenDirty, cLenPrimed, x, nestedIsComputed,
                   cDelVal, cDelPrimed>>

Next ==
    \/ ReadCLen
    \/ ArrayPush
    \/ ReplaceNestedWithComputed
    \/ ReadCDel
    \/ DeleteX

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ arrLen \in 1..3
    /\ cLenDirty \in BOOLEAN
    /\ nestedIsComputed \in BOOLEAN
    /\ xExists \in BOOLEAN
    /\ cDelDirty \in BOOLEAN

\* #120 item 2: When cLen is not dirty, its cached value must equal arrLen
ArrayLengthComputedFresh ==
    (~cLenDirty) => (cLenVal = arrLen)

\* #120 item 3: After replacing s.obj.val with computed(), reader sees evaluated computed value
NestedComputedReplaceFresh ==
    nestedIsComputed => (nestedSignalVal = ExpectedNestedVal)

\* CE-13: When cDel is not dirty, its cached value must match (x ?? 0) + 1 even after delete s.x
DeleteRefreshesComputed ==
    (~cDelDirty) => (cDelVal = ExpectedCDel)
=============================================================================
