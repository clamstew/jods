------------------------- MODULE ComputedEdgeCases -------------------------
(*
 * TLA+ specification covering computed-value edge cases.
 *
 * Status at clamstew/jods main @ 97921d84fc8cecf845b551f5a428f7b668e7d680 (jods@3.4.0):
 *   - Issue #120 item 2 (BUG-120-2): FIXED by PR #121 (merged 2026-12-19).
 *     Array mutators now update the nested "length" signal (proxy.ts:153-159),
 *     so "const arr = s.items; computed(() => arr.length)" is fresh after push.
 *     The model abstracts the saved-reference form.
 *   - Issue #120 item 3 (BUG-120-3): FIXED by PR #121. Replacing a nested plain
 *     property with computed() (s.obj.val = computed(...)) registers the
 *     definition and writes the nested signal (proxy.ts:211-218), so readers
 *     see the evaluated computed value.
 *   - CE-13: FIXED since f4c60f9 (PR #107). delete keeps a tombstoned signal
 *     (__del, delete.ts:25,27) so a computed stays bound and a re-added
 *     key notifies.
 *
 * Mode = "main"          : main @ 97921d84 (after PR #121): all three fixed
 * Mode = "main_f4c60f9"  : main @ f4c60f9 (after PR #107, before PR #121):
 *                          #120 items 2 and 3 open, CE-13 fixed
 * Mode = "main_e857da1"  : earlier baseline e857da1 (all three open)
 * Mode = "fixed_pr121"   : PR #121 as originally proposed (fixes #120 item 2 only)
 * Mode = "fixed_all"     : hypothetical fix of all three
 *
 * Maps to (clamstew/jods @ 97921d84fc8cecf845b551f5a428f7b668e7d680):
 *   - src/core/store/proxy.ts (nested get: array mutators 122-166, length
 *       signal sync 183-187; nested set 244-297, nested computed assignment
 *       247-254)
 *   - src/core/store/traps/set.ts (computed key, non-batch 34-61)
 *   - src/core/store/traps/delete.ts (deletePropertyTrap 11-51, tombstone 25, pruneIdleTombstones 35/41; helpers.ts 31-46)
 *   - src/computed/index.ts (computed 73-199, markDirty 86-121)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Mode,       \* "main_e857da1", "main_f4c60f9", "main" (= main @ 35876335), "fixed_pr121", or "fixed_all"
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
