---------------------------- MODULE DynamicDeps ----------------------------
(*
 * TLA+ specification covering Issue #95.
 *
 * Status at clamstew/jods main @ 3587633538d549b40d3f9970a4b589090f945583
 * (PR #107 merged):
 *   1. Conditional dependency re-tracking (CE-11, #95 item 1): FIXED by PR #107
 *      (retrack() re-collects deps on every notification, subscription.ts:131-189).
 *   2. New top-level keys added after other keys are already tracked (#95 item 2,
 *      BUG-95-2): NOT fixed by PR #107. A dependency-tracking subscriber is still
 *      not notified when s.c = 42 adds a new key (set.ts:69-72 creates the
 *      signal but no existing subscriber tracks the new key).
 *   3. Throwing initial subscribe() (CE-9, #95 item 3): FIXED by PR #107, which
 *      wraps the initial call in try/catch/finally and unsubscribes the throwing
 *      subscriber (subscription.ts:291-332).
 *
 * Mode = "main"          : main @ 81a06e9c (items 1 and 3 fixed, item 2 still open)
 * Mode = "main_e857da1"  : earlier baseline e857da1 (all three open)
 * Mode = "hypothetical_fix_all_95": hypothetical fix of all three #95 items,
 *     including new-key notification. This is NOT what PR #107 shipped; PR #107
 *     did not fix item 2. (Previously named "fixed_pr107", which was misleading.)
 *
 * Maps to (clamstew/jods @ 81a06e9c4cfea8043bdfdd049664fc71c220f1c8, jods@3.2.0):
 *   - src/core/store/subscription.ts (subscribe_impl 96-333, retrack 131-189,
 *       trackingCallback 191-235, initial call 291-332)
 *   - src/core/store/signal.ts (currentSubscriber 4, getCurrentSubscriber 19,
 *       setCurrentSubscriber 24-26)
 *   - src/core/store/traps/set.ts (new key signal creation 153-159)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Mode,       \* "main_e857da1", "main" (= main @ 81a06e9c), or "hypothetical_fix_all_95"
    MaxSteps    \* e.g. 5

VARIABLES
    a, b,               \* initial keys in {0, 1}
    cExists, cVal,      \* dynamically added top-level key c
    subActive,          \* whether subscriber is registered
    trackedKeys,        \* subset of {"a", "b", "c"} currently tracked by subscriber
    seenA, seenB, seenC,\* last values observed by subscriber
    currentSubLeaked,   \* TRUE if currentSubscriber was left non-null after throw
    busyLeaked,         \* TRUE if subscriber busy flag was left TRUE after throw
    unintendedDepLeak,  \* TRUE if an unrelated read attached the dead throwing sub
    steps

vars == <<a, b, cExists, cVal, subActive, trackedKeys, seenA, seenB, seenC,
          currentSubLeaked, busyLeaked, unintendedDepLeak, steps>>

Init ==
    /\ a = 0
    /\ b = 0
    /\ cExists = FALSE
    /\ cVal = 0
    /\ subActive = FALSE
    /\ trackedKeys = {}
    /\ seenA = -1
    /\ seenB = -1
    /\ seenC = -1
    /\ currentSubLeaked = FALSE
    /\ busyLeaked = FALSE
    /\ unintendedDepLeak = FALSE
    /\ steps = 0

\* Subscribe conditional subscriber: reads a; if a = 1 also reads b; if cExists also reads c
SubscribeCond ==
    /\ steps < MaxSteps
    /\ ~subActive
    /\ subActive' = TRUE
    /\ trackedKeys' = {"a"} \cup (IF a = 1 THEN {"b"} ELSE {}) \cup (IF cExists THEN {"c"} ELSE {})
    /\ seenA' = a
    /\ seenB' = IF a = 1 THEN b ELSE -1
    /\ seenC' = IF cExists THEN cVal ELSE -1
    /\ currentSubLeaked' = FALSE
    /\ busyLeaked' = FALSE
    /\ steps' = steps + 1
    /\ UNCHANGED <<a, b, cExists, cVal, unintendedDepLeak>>

\* Subscribe a callback that throws during initial call
SubscribeThrows ==
    /\ steps < MaxSteps
    /\ ~subActive
    /\ IF Mode = "main_e857da1" THEN
           \* No try/finally: currentSubscriber & busy stay stuck!
           /\ currentSubLeaked' = TRUE
           /\ busyLeaked' = TRUE
       ELSE
           \* PR #107 adds try/finally: resets currentSubscriber and busy
           /\ currentSubLeaked' = FALSE
           /\ busyLeaked' = FALSE
    /\ steps' = steps + 1
    /\ UNCHANGED <<a, b, cExists, cVal, subActive, trackedKeys, seenA, seenB, seenC, unintendedDepLeak>>

\* Unrelated external read of s.b while currentSubscriber might be leaked
ExternalReadB ==
    /\ steps < MaxSteps
    /\ IF currentSubLeaked THEN
           unintendedDepLeak' = TRUE
       ELSE
           UNCHANGED unintendedDepLeak
    /\ steps' = steps + 1
    /\ UNCHANGED <<a, b, cExists, cVal, subActive, trackedKeys, seenA, seenB, seenC,
                   currentSubLeaked, busyLeaked>>

\* Write s.a = v
WriteA(v) ==
    /\ steps < MaxSteps
    /\ v \in {0, 1} /\ v # a
    /\ a' = v
    /\ IF subActive /\ ("a" \in trackedKeys) THEN
           /\ seenA' = v
           /\ seenB' = IF v = 1 THEN b ELSE -1
           /\ seenC' = IF cExists THEN cVal ELSE -1
           /\ IF Mode \in {"hypothetical_fix_all_95", "main"} THEN
                  \* Re-track dependencies on every notification!
                  trackedKeys' = {"a"} \cup (IF v = 1 THEN {"b"} ELSE {}) \cup (IF cExists THEN {"c"} ELSE {})
              ELSE
                  \* main_e857da1: dependencies frozen at initial subscribe call
                  UNCHANGED trackedKeys
       ELSE
           UNCHANGED <<trackedKeys, seenA, seenB, seenC>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<b, cExists, cVal, subActive, currentSubLeaked, busyLeaked, unintendedDepLeak>>

\* Write s.b = v
WriteB(v) ==
    /\ steps < MaxSteps
    /\ v \in {0, 1} /\ v # b
    /\ b' = v
    /\ IF subActive /\ ("b" \in trackedKeys) THEN
           /\ seenA' = a
           /\ seenB' = IF a = 1 THEN v ELSE -1
           /\ seenC' = IF cExists THEN cVal ELSE -1
           /\ IF Mode \in {"hypothetical_fix_all_95", "main"} THEN
                  trackedKeys' = {"a"} \cup (IF a = 1 THEN {"b"} ELSE {}) \cup (IF cExists THEN {"c"} ELSE {})
              ELSE
                  UNCHANGED trackedKeys
       ELSE
           UNCHANGED <<trackedKeys, seenA, seenB, seenC>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<a, cExists, cVal, subActive, currentSubLeaked, busyLeaked, unintendedDepLeak>>

\* Add new top-level key s.c = 1 (after subscriber already tracked s.a)
AddNewKeyC ==
    /\ steps < MaxSteps
    /\ ~cExists
    /\ cExists' = TRUE
    /\ cVal' = 1
    /\ IF subActive /\ Mode = "hypothetical_fix_all_95" THEN
           \* Fixed: adding a new key notifies subscribers watching object keys / re-tracks c
           /\ seenA' = a
           /\ seenB' = IF a = 1 THEN b ELSE -1
           /\ seenC' = 1
           /\ trackedKeys' = {"a"} \cup (IF a = 1 THEN {"b"} ELSE {}) \cup {"c"}
       ELSE
           \* main_e857da1 (#95 item 2): new top-level key skips subscriber that already tracked a
           UNCHANGED <<trackedKeys, seenA, seenB, seenC>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<a, b, subActive, currentSubLeaked, busyLeaked, unintendedDepLeak>>

Next ==
    \/ SubscribeCond
    \/ SubscribeThrows
    \/ ExternalReadB
    \/ \E v \in {0, 1} : WriteA(v)
    \/ \E v \in {0, 1} : WriteB(v)
    \/ AddNewKeyC

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ a \in {0, 1}
    /\ b \in {0, 1}
    /\ cExists \in BOOLEAN
    /\ currentSubLeaked \in BOOLEAN

\* #95 item 1 (CE-11): When a = 1, active subscriber must see current b
ConditionalDepNotifiesAfterBranchFlip ==
    (subActive /\ a = 1) => (seenB = b)

\* #95 item 2: When new top-level key c is added, active subscriber must see it
NewKeyNotifiesSubscriber ==
    (subActive /\ cExists) => (seenC = cVal)

\* #95 item 3 (CE-9): Throwing subscribe must never leak currentSubscriber / busy
NoLeakedTrackingAfterThrow ==
    (~currentSubLeaked) /\ (~busyLeaked) /\ (~unintendedDepLeak)
=============================================================================
