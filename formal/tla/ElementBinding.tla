--------------------------- MODULE ElementBinding ---------------------------
(*
 * TLA+ specification covering JodsElement multi-store binding and branch
 * dependency cleanup (Issue #105 / PR #108).
 *
 * Covers bugs:
 *   - JodsElement.connectedCallback() paints once per bound store (N stores ->
 *     N synchronous initial _paint() calls) on main e857da1 and main a2af28f.
 *     PR #108 fixed this, and jods@5.0.0 preserves single initial paint using a
 *     single element Watcher (w.a = 1) tracked by watch() during _paint().
 *   - Leaving a conditional branch that read a second store (S2) continues
 *     triggering paints on S2 writes until stale deps are cleared; in jods@5.0.0
 *     relink() detaches sources no longer read in the latest _paint().
 *
 * Maps to (clamstew/jods @ f2ed94d8c90e16d0cc9fc73f350edeacd2c599a4, jods@6.2.7):
 *   - src/element/index.ts (static define 167-218, setAttribute 240-243,
 *       disconnectedCallback 244-261, connectedCallback 263-341, update 343-354,
 *       _paint 356-405; note: static props/dev deep-freeze, static hydrate SSR
 *       node adoption, ancestor() (src/element/ancestor.ts:1-47, PR #623 assignedSlot walk, PR #644 throws by default with { optional: true } opt-out), PR #614 watch(0, ...) child lifecycle read isolation (248, 307, 333, 339), PR #667/#674 dev-only own-field warnings (src/element/hints.ts, index.ts:368, 394), PR #682 Symbol-only read guard (index.ts:372), and zero-config auto-tracking are unmodelled)
 *   - src/core/store/engine.ts (Watcher.a element scheduling in news 270-296,
 *       watch 106-128, relink 164-170, stop 171-174)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Mode,       \* "main_e857da1", "main_a2af28f", "main" (= main @ f2ed94d8c), or "fixed_pr108"
    MaxSteps    \* e.g. 5

VARIABLES
    connected,          \* element mounted
    tab,                \* store S1 state: "home" or "detail"
    detailVal,          \* store S2 state: 0 or 1
    initialPaintCount,  \* synchronous paints during connectedCallback
    totalPaints,        \* total paint count
    s2Tracked,          \* whether element is still subscribed to S2 writes
    stalePaintOccurred, \* TRUE if S2 write painted while tab = "home"
    steps

vars == <<connected, tab, detailVal, initialPaintCount, totalPaints,
          s2Tracked, stalePaintOccurred, steps>>

Init ==
    /\ connected = FALSE
    /\ tab = "detail"
    /\ detailVal = 0
    /\ initialPaintCount = 0
    /\ totalPaints = 0
    /\ s2Tracked = FALSE
    /\ stalePaintOccurred = FALSE
    /\ steps = 0

\* Mount element bound to 2 stores (S1: tab, S2: detailVal)
Connect ==
    /\ steps < MaxSteps
    /\ ~connected
    /\ connected' = TRUE
    /\ s2Tracked' = (tab = "detail")
    /\ IF Mode \in {"main_e857da1", "main_a2af28f"} THEN
           \* Bug (#105): subscribes to S1 and S2 separately -> 2 sync initial paints!
           /\ initialPaintCount' = 2
           /\ totalPaints' = totalPaints + 2
       ELSE
           \* PR #108 fix (withSubscriberBag): single initial paint across all stores
           /\ initialPaintCount' = 1
           /\ totalPaints' = totalPaints + 1
    /\ steps' = steps + 1
    /\ UNCHANGED <<tab, detailVal, stalePaintOccurred>>

\* Switch tab from "detail" to "home" (leaves branch that reads S2)
SwitchToHome ==
    /\ steps < MaxSteps
    /\ connected
    /\ tab = "detail"
    /\ tab' = "home"
    /\ totalPaints' = totalPaints + 1
    /\ IF Mode = "main_e857da1" THEN
           \* Stale S2 dep remains subscribed
           UNCHANGED s2Tracked
       ELSE
           \* PR #108 fix: clears stale deps before bag paint -> S2 unsubscribed
           s2Tracked' = FALSE
    /\ steps' = steps + 1
    /\ UNCHANGED <<connected, detailVal, initialPaintCount, stalePaintOccurred>>

\* Mutate S2 (detailVal)
WriteDetail ==
    /\ steps < MaxSteps
    /\ connected
    /\ detailVal' = 1 - detailVal
    /\ IF s2Tracked THEN
           /\ totalPaints' = totalPaints + 1
           /\ stalePaintOccurred' = IF tab = "home" THEN TRUE ELSE stalePaintOccurred
       ELSE
           UNCHANGED <<totalPaints, stalePaintOccurred>>
    /\ steps' = steps + 1
    /\ UNCHANGED <<connected, tab, initialPaintCount, s2Tracked>>

Next ==
    \/ Connect
    \/ SwitchToHome
    \/ WriteDetail

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ connected \in BOOLEAN
    /\ tab \in {"home", "detail"}
    /\ detailVal \in {0, 1}
    /\ s2Tracked \in BOOLEAN

\* #105 / PR #108: Mounting an element bound to N stores must do exactly 1 initial paint
SingleInitialPaint ==
    connected => (initialPaintCount = 1)

\* PR #108: Leaving a branch that read S2 must stop S2 writes from painting
NoStaleBranchPaints ==
    ~stalePaintOccurred
=============================================================================
