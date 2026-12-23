--------------------------- MODULE ElementBinding ---------------------------
(*
 * TLA+ specification covering JodsElement multi-store binding and branch
 * dependency cleanup (Issue #105 / PR #108).
 *
 * Covers bugs:
 *   - JodsElement.connectedCallback() paints once per bound store (N stores ->
 *     N synchronous initial _paint() calls) on main e857da1 and main a2af28f.
 *     PR #108 (merged in 9cd55ec) collects the connect-time subscriptions in a
 *     subscriber bag and paints once after subscribing, so main @ 97921d84
 *     paints once.
 *   - Leaving a conditional branch that read a second store (S2) continues
 *     triggering paints on S2 writes until stale deps are cleared.
 *
 * Maps to (clamstew/jods @ 97921d84fc8cecf845b551f5a428f7b668e7d680, jods@3.4.0):
 *   - src/element/index.ts (connectedCallback 292-351, _paint 366-422; note: static props
 *     and dev-only deep-freeze at lines 47-153, static define() with dev ordering warning
 *     at 203-253 (#225), static hydrate skip + dirty tracking (setAttribute 281-284,
 *     connectedCallback 338-350, update 352-365, _paint 379) and DSD warning (295-302),
 *     Node/Node[] render mounting (_paint 378-396), and zero-config auto-tracking fallback
 *     in _paint 403-416 / _q 254-261 added in PR #217 / #213 when no explicit store/stores
 *     are declared are unmodelled)
 *   - src/core/store/subscriber-bag.ts (withSubscriberBag 32-41,
 *     runWithSubscriberBag 43-65)
 *   - src/core/store/subscription.ts (connect-time bag option { j: 1 }, 284-289)
 *)
EXTENDS Integers, FiniteSets

CONSTANTS
    Mode,       \* "main_e857da1", "main_a2af28f", "main" (= main @ 97921d84), or "fixed_pr108"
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
