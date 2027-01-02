---------------------------- MODULE HistoryCore ----------------------------
(*
 * HistoryCore - abstract model of jods@7.0.0 change-based time-travel history
 * (src/history/core.ts, lines 1-296 (Turn-based rewrite in 7.0), pinned at 795fe5753f573a3cdbe03db1802c6c3251fc431d).
 *
 * Source mapping (src/history/core.ts @ 795fe5753):
 *   - Step type (gone = Object.keys(was)) : line 6
 *   - stays(was, now)               : line 13 (used in differ:20 and go:158)
 *   - differ(a, b, ...)             : lines 15-23 (line 20: !(k in a) && step?.get(b)?.[2]?.includes(k))
 *   - shows(v, step)                : lines 29-33
 *   - History constructor & state   : lines 49-72 (steps, at, now, time, going)
 *   - open()                        : lines 73-76
 *   - live getters (canUndo, canRedo,
 *     currentIndex, length)         : lines 77-82
 *   - note(n)                       : lines 94-102 (line 101: captures copy(n.o) and Object.keys(was))
 *   - join(step)                    : lines 103-106
 *   - end()                         : lines 107-136 (throttleMs join(last), maxEntries cap)
 *   - flush()                       : lines 137-140
 *   - go(by, to)                    : lines 141-177 (line 154: had[1]=copy(o) keeps had[2]; line 158: back || k in was || !had[2]?.includes(k))
 *   - own methods (undo, redo,
 *     travelTo, flush, clear,
 *     destroy)                      : lines 179-195
 *   - active option                 : lines 199-203
 *
 * Modes:
 *   - Mode = "v610" (aliases "main", "fixed"): exact behaviour of main @ 795fe5753
 *       (jods@7.0.0, unchanged from 6.1.0 PR #650 fixing issue #649 / HIST-3). Each step records the
 *       pre-step own keys had[2] = Object.keys(was) once in note() (line 101),
 *       which stays immutable across join(last) and go() swaps (line 154).
 *       In go() (line 158), stays() is guarded by (back || k in was || !had[2]?.includes(k)):
 *       undo (back=TRUE) applies the original stays() rule, while redo (back=FALSE)
 *       drops a function key that is missing in was and existed before that step.
 *       In differ() (line 20, called by shows()), !(k in a) && step?.get(b)?.[2]?.includes(k)
 *       prevents travelTo() from overshooting a delete-computed step. Passes all 7 invariants.
 *   - Mode = "v600": historical behaviour of jods@6.0.0 (e434023bb, before PR #650).
 *       stays(undefined, computedFn) returns true without per-step pre-key checks,
 *       so undo() then redo() across delete s.dbl resurrects the deleted computed
 *       (issue #649 / HIST-3 regression, violating DeletedComputedNotResurrected
 *       and ComputedMatchesHistoryPosition) and causes travelTo() to overshoot past
 *       the deleted step because shows() calls differ()/stays().
 *   - Mode = "pr650a": historical behaviour of PR #650 first attempt (715b4427):
 *       go() guards stays() with (back || k in was), while shows()/differ() is
 *       unchanged. Fixes #649 computed resurrection on redo
 *       (DeletedComputedNotResurrected passes), but overcorrects: a computed
 *       added after undo() is dropped by redo() / forward travelTo() (violating
 *       AddedFunctionSurvivesTravel and ComputedMatchesHistoryPosition), and
 *       travelTo() forward onto a delete-computed step still overshoots.
 *
 * Modelled:
 *   - One root store object with one plain numeric key count (0..MaxCount) and
 *     one computed slot dbl (NoDef or multiplier in {2, 3, 4}).
 *   - Change-based Step[] undo stack (each step stores the pre-turn snapshot
 *     and swaps it in place with the live store on go()).
 *   - Turn coalescing via open turn now (note -> queueMicrotask(end) / flush).
 *   - Reactive getters length, currentIndex, canUndo, canRedo (including
 *     open-turn values before end()/flush()).
 *   - undo(), redo(), travelTo(index) with index clamping and the seen/shows()
 *     loop (lines 245-259).
 *   - maxEntries capping steps.length, future-branch truncation on write after
 *     travel, clear(), destroy(), and options.active = false.
 *   - throttleMs > 0 coalescing via join(last) within an open throttle window
 *     counted from the first step, reset by flush() or window elapse (Tick).
 *   - Ghost sequence gstates tracking the intended store state at each cursor
 *     position 0..Len(steps) for StateMatchesCurrentEntry,
 *     DeletedComputedNotResurrected, AddedFunctionSurvivesTravel, and
 *     ComputedMatchesHistoryPosition.
 *
 * Not modelled (abstraction limits):
 *   - Nested objects, arrays, Dates, Maps, and multi-store references.
 *   - Plain function methods (only computed functions are modelled in dbl;
 *     note that stays() treats plain methods identically to newly added
 *     computed functions when was === undefined).
 *   - DOM input/beforeinput typing-coalescing heuristics (onInput, kind, typed,
 *     cut, 1000 ms typing pause; lines 148-158, 195, 216-227).
 *   - Subscriber notifications (cell, old, say, going re-entrancy writes).
 *   - Bounded state space (MaxCount, MaxEntries, MaxSteps).
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Mode,          \* "v610" (aliases "main", "fixed"), "v600", or "pr650a"
    MaxCount,      \* e.g. 3
    MaxEntries,    \* e.g. 3 (caps Len(steps))
    ThrottleMs,    \* 0 or > 0
    MaxSteps,      \* step bound
    StartActive    \* TRUE or FALSE (options.active)

NoDef   == 0
Deleted == -1
Mults   == {2, 3, 4}
Defs    == {NoDef} \cup Mults
GDefs   == Defs \cup {Deleted}

NoSnap == [count |-> 1, dbl |-> NoDef]

VARIABLES
    count, live,
    steps, at, hasNow, nowSnap, inThrottle, recording, windows,
    gstates,
    stepCount, lastAction

histVars == <<steps, at, hasNow, nowSnap, inThrottle, recording, windows>>
vars     == <<count, live, histVars, gstates, stepCount, lastAction>>

V610   == Mode \in {"v610", "main", "fixed"}
Pr650a == Mode = "pr650a"

\* ---------- stays() and differ() (src/history/core.ts:13-23) ----------

\* Line 13: typeof now === "function" && (was === undefined || ...)
\* For slot dbl (either NoDef or a computed with COMPUTED_SYMBOL), this reduces
\* to: now is a computed and was is NoDef.
Stays(wasDbl, nowDbl) ==
    nowDbl # NoDef /\ wasDbl = NoDef

\* Restore-time stays() in go() (line 158 in v610, line 151 in v600, line 152 in pr650a):
\*   - v610   : Stays(sRec.dbl, nowDbl) /\ (back \/ sRec.dbl # NoDef \/ ~sRec.hadDbl)
\*   - pr650a : (back \/ sRec.dbl # NoDef) /\ Stays(sRec.dbl, nowDbl)
\*   - v600   : Stays(sRec.dbl, nowDbl)
RestoreStays(sRec, nowDbl, back) ==
    IF V610 THEN Stays(sRec.dbl, nowDbl) /\ (back \/ sRec.dbl # NoDef \/ ~sRec.hadDbl)
    ELSE IF Pr650a THEN (back \/ sRec.dbl # NoDef) /\ Stays(sRec.dbl, nowDbl)
    ELSE Stays(sRec.dbl, nowDbl)

\* Lines 15-23: whether object b differs from snapshot a, ignoring stays() keys.
Differ(a, b) ==
    a.count # b.count \/ (a.dbl # b.dbl /\ ~Stays(a.dbl, b.dbl))

\* Lines 20, 29-33: shows(s.x.o, step) -> differ(was, o, 1, step) for the root store object.
\* In v610, line 20 adds: || !(k in a) && step?.get(b)?.[2]?.includes(k).
\* Note: pr650a leaves shows()/differ() unchanged (same as v600).
DifferForStep(sRec, o) ==
    IF V610
    THEN sRec.count # o.count \/ (sRec.dbl # o.dbl /\ (~Stays(sRec.dbl, o.dbl) \/ (sRec.dbl = NoDef /\ sRec.hadDbl)))
    ELSE Differ(sRec, o)

\* ---------- open() and live getters (src/history/core.ts:73-82) ----------

LiveObj == [count |-> count, dbl |-> live]

Open == hasNow /\ Differ(nowSnap, LiveObj)

LiveCanUndo == (at > 0) \/ Open
LiveCanRedo == (at < Len(steps)) /\ ~Open
LiveCur ==
    LET raw == at + (IF Open THEN 1 ELSE 0)
    IN IF raw > MaxEntries THEN MaxEntries ELSE raw
LiveLen == IF Open THEN LiveCur ELSE Len(steps)

\* ---------- ghost propagation for intentional stays() ----------

\* Whether every step between 1-based gstates indices i and j has dbl = NoDef
\* and is not a delete step (so a newly added computed stays across them).
StaysAcross(st, i, j) ==
    LET lo == IF i < j THEN i ELSE j
        hi == IF i < j THEN j - 1 ELSE i - 1
    IN \A k \in lo..hi : st[k].dbl = NoDef /\ ~st[k].hadDbl

PropagateComputed(gs, st, pos, m) ==
    [i \in 1..Len(gs) |->
        IF StaysAcross(st, i, pos)
        THEN [count |-> gs[i].count, dbl |-> m]
        ELSE gs[i]]

\* ---------- pure end() / flush() helper (src/history/core.ts:107-140) ----------

CommitTurn(resetThrottle) ==
    IF ~hasNow THEN
        [steps      |-> steps,
         at         |-> at,
         inThrottle |-> IF resetThrottle THEN FALSE ELSE inThrottle,
         windows    |-> IF resetThrottle /\ inThrottle THEN windows + 1 ELSE windows,
         gstates    |-> gstates]
    ELSE IF Open THEN
        IF ThrottleMs > 0 /\ inThrottle /\ at > 0 THEN
            \* Line 112: join(last) keeps last's pre-step snapshot and had[2] keys
            \* unchanged (line 105: if (!step.has(o)) step.set(o, [...had])).
            LET last == steps[at]
                newSt == steps
                newGVal == IF live = NoDef /\ (last.dbl # NoDef \/ gstates[at + 1].dbl = Deleted)
                           THEN Deleted ELSE live
                gs1 == [gstates EXCEPT ![at + 1] = [count |-> count, dbl |-> newGVal]]
                gs2 == IF last.dbl = NoDef
                       THEN PropagateComputed(gs1, newSt, at + 1, live)
                       ELSE gs1
            IN [steps      |-> newSt,
                at         |-> at,
                inThrottle |-> IF resetThrottle THEN FALSE ELSE TRUE,
                windows    |-> IF resetThrottle THEN windows + 1 ELSE windows,
                gstates    |-> gs2]
        ELSE
            \* Lines 118-125: truncate future, push step with had[2] = Object.keys(was), cap at MaxEntries.
            LET baseSt == SubSeq(steps, 1, at)
                newStep == [count  |-> nowSnap.count,
                            dbl    |-> nowSnap.dbl,
                            hadDbl |-> (nowSnap.dbl # NoDef)]
                pushedSt == Append(baseSt, newStep)
                over == Len(pushedSt) > MaxEntries
                newSt == IF over THEN Tail(pushedSt) ELSE pushedSt
                newAt == Len(newSt)
                baseGs == SubSeq(gstates, 1, at + 1)
                newGVal == IF live = NoDef /\ (nowSnap.dbl # NoDef \/ baseGs[at + 1].dbl = Deleted)
                           THEN Deleted ELSE live
                pushedGs == Append(baseGs, [count |-> count, dbl |-> newGVal])
                gs1 == IF over THEN Tail(pushedGs) ELSE pushedGs
                gs2 == IF nowSnap.dbl = NoDef /\ live # NoDef
                       THEN PropagateComputed(gs1, newSt, newAt + 1, live)
                       ELSE gs1
            IN [steps      |-> newSt,
                at         |-> newAt,
                inThrottle |-> IF resetThrottle THEN FALSE ELSE (ThrottleMs > 0),
                windows    |-> IF resetThrottle /\ ThrottleMs > 0 THEN windows + 1 ELSE windows,
                gstates    |-> gs2]
    ELSE
        \* ~Open: e.g. adding a computed value to a NoDef slot, or reverting count
        \* within the same turn. No step is pushed.
        LET gs1 == IF nowSnap.dbl = NoDef /\ live # NoDef
                   THEN PropagateComputed(gstates, steps, at + 1, live)
                   ELSE gstates
        IN [steps      |-> steps,
            at         |-> at,
            inThrottle |-> IF resetThrottle THEN FALSE ELSE inThrottle,
            windows    |-> IF resetThrottle /\ inThrottle THEN windows + 1 ELSE windows,
            gstates    |-> gs1]

\* ---------- go(by, to) loop (src/history/core.ts:141-166) ----------

RECURSIVE GoLoop(_, _, _, _, _, _)
GoLoop(st, curAt, curO, goal, back, seen) ==
    LET hasStep  == IF back THEN curAt >= 1 ELSE curAt < Len(st)
        needMore == ~seen \/ (IF back THEN curAt > goal ELSE curAt < goal)
    IN IF ~(hasStep /\ needMore) THEN
           [steps |-> st, at |-> curAt, o |-> curO]
       ELSE
           LET idx == IF back THEN curAt ELSE curAt + 1
               sRec == st[idx]
               stepShows == DifferForStep(sRec, curO)
               nextDbl == IF RestoreStays(sRec, curO.dbl, back) THEN curO.dbl ELSE sRec.dbl
               nextO == [count |-> sRec.count, dbl |-> nextDbl]
               \* Line 154: had[1] = copy(o); had[2] (hadDbl) is never mutated.
               nextStep == [count |-> curO.count, dbl |-> curO.dbl, hadDbl |-> sRec.hadDbl]
               nextSt == [st EXCEPT ![idx] = nextStep]
               nextAt == IF back THEN curAt - 1 ELSE curAt + 1
           IN GoLoop(nextSt, nextAt, nextO, goal, back, seen \/ stepShows)

\* ---------- init ----------

Init ==
    /\ count = 1
    /\ live = NoDef
    /\ steps = <<>>
    /\ at = 0
    /\ hasNow = FALSE
    /\ nowSnap = NoSnap
    /\ inThrottle = FALSE
    /\ recording = StartActive
    /\ windows = 1
    /\ gstates = <<[count |-> 1, dbl |-> NoDef]>>
    /\ stepCount = 0
    /\ lastAction = "init"

Guard == stepCount < MaxSteps

NoteBefore ==
    IF recording THEN
        IF hasNow THEN UNCHANGED <<hasNow, nowSnap>>
        ELSE /\ hasNow' = TRUE
             /\ nowSnap' = [count |-> count, dbl |-> live]
    ELSE UNCHANGED <<hasNow, nowSnap>>

\* ---------- actions ----------

\* s.count = v
Write(v) ==
    /\ Guard
    /\ v # count
    /\ NoteBefore
    /\ count' = v
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "write"
    /\ UNCHANGED <<live, steps, at, inThrottle, recording, windows, gstates>>

\* s.dbl = computed(() => m * s.count) outside a batch
AssignComputed(m) ==
    /\ Guard
    /\ NoteBefore
    /\ live' = m
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "assignComputed"
    /\ UNCHANGED <<count, steps, at, inThrottle, recording, windows, gstates>>

\* batch(s, () => { s.dbl = computed(() => m * s.count) })
\* In 6.0, note(n) runs synchronously inside batch() just as outside it.
AssignComputedInBatch(m) ==
    /\ Guard
    /\ NoteBefore
    /\ live' = m
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "assignComputedInBatch"
    /\ UNCHANGED <<count, steps, at, inThrottle, recording, windows, gstates>>

\* delete s.dbl
DeleteComputed ==
    /\ Guard
    /\ live # NoDef
    /\ NoteBefore
    /\ live' = NoDef
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "deleteComputed"
    /\ UNCHANGED <<count, steps, at, inThrottle, recording, windows, gstates>>

\* queueMicrotask(end) commits the open turn (src/history/core.ts:107-136)
End ==
    /\ Guard
    /\ hasNow
    /\ LET c == CommitTurn(FALSE) IN
       /\ steps' = c.steps
       /\ at' = c.at
       /\ inThrottle' = c.inThrottle
       /\ windows' = c.windows
       /\ gstates' = c.gstates
    /\ hasNow' = FALSE
    /\ nowSnap' = NoSnap
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "end"
    /\ UNCHANGED <<count, live, recording>>

\* h.flush() commits the open turn and resets time = 0 (src/history/core.ts:137-140)
Flush ==
    /\ Guard
    /\ hasNow \/ inThrottle
    /\ LET c == CommitTurn(TRUE) IN
       /\ steps' = c.steps
       /\ at' = c.at
       /\ inThrottle' = c.inThrottle
       /\ windows' = c.windows
       /\ gstates' = c.gstates
    /\ hasNow' = FALSE
    /\ nowSnap' = NoSnap
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "flush"
    /\ UNCHANGED <<count, live, recording>>

\* Throttle window elapses (Date.now() - time >= throttleMs); also settles any
\* pending microtask end() so trace-validator's sleep(ms) maps to one action.
Tick ==
    /\ Guard
    /\ ThrottleMs > 0
    /\ LET c == CommitTurn(TRUE) IN
       /\ steps' = c.steps
       /\ at' = c.at
       /\ inThrottle' = FALSE
       /\ windows' = c.windows
       /\ gstates' = c.gstates
    /\ hasNow' = FALSE
    /\ nowSnap' = NoSnap
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "tick"
    /\ UNCHANGED <<count, live, recording>>

\* go(by, to): undo(), redo(), travelTo(goal) (src/history/core.ts:141-177)
\* Calls flush() first, then steps toward goal with natural clamping at 0..Len(steps).
Go(goal) ==
    /\ Guard
    /\ LET c == CommitTurn(TRUE)
           back == goal < c.at
           seen0 == (goal = c.at)
           res == GoLoop(c.steps, c.at, LiveObj, goal, back, seen0)
       IN /\ steps' = res.steps
          /\ at' = res.at
          /\ count' = res.o.count
          /\ live' = res.o.dbl
          /\ inThrottle' = FALSE
          /\ windows' = c.windows
          /\ gstates' = c.gstates
    /\ hasNow' = FALSE
    /\ nowSnap' = NoSnap
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "travel"
    /\ UNCHANGED <<recording>>

Undo ==
    LET c == CommitTurn(TRUE)
    IN Go(c.at - 1)

Redo ==
    LET c == CommitTurn(TRUE)
    IN Go(c.at + 1)

Travel(t) == Go(t)

\* h.clear() (src/history/core.ts:184-189): flushes, clears steps and at = 0.
Clear ==
    /\ Guard
    /\ LET c == CommitTurn(TRUE)
           curG == c.gstates[c.at + 1].dbl
           keptG == IF live = NoDef THEN (IF curG = Deleted THEN Deleted ELSE NoDef) ELSE live
       IN /\ steps' = <<>>
          /\ at' = 0
          /\ inThrottle' = FALSE
          /\ windows' = 1
          /\ gstates' = <<[count |-> count, dbl |-> keptG]>>
    /\ hasNow' = FALSE
    /\ nowSnap' = NoSnap
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "clear"
    /\ UNCHANGED <<count, live, recording>>

\* h.destroy() (src/history/core.ts:190-195): stops recording; travel still works.
Destroy ==
    /\ Guard
    /\ recording
    /\ recording' = FALSE
    /\ stepCount' = stepCount + 1
    /\ lastAction' = "destroy"
    /\ UNCHANGED <<count, live, steps, at, hasNow, nowSnap, inThrottle, windows, gstates>>

Next ==
    \/ \E v \in 0..MaxCount : Write(v)
    \/ \E m \in Mults : AssignComputed(m)
    \/ \E m \in Mults : AssignComputedInBatch(m)
    \/ DeleteComputed
    \/ End
    \/ Flush
    \/ Tick
    \/ Undo
    \/ Redo
    \/ \E t \in -1..(MaxEntries + 1) : Travel(t)
    \/ Clear
    \/ Destroy

Spec == Init /\ [][Next]_vars

\* ---------- invariants ----------

TypeOK ==
    /\ count \in 0..MaxCount
    /\ live \in Defs
    /\ Len(steps) <= MaxEntries
    /\ at \in 0..Len(steps)
    /\ hasNow \in BOOLEAN
    /\ inThrottle \in BOOLEAN
    /\ recording \in BOOLEAN
    /\ Len(gstates) = Len(steps) + 1
    /\ LiveCur \in 0..MaxEntries
    /\ LiveLen \in 0..MaxEntries
    /\ LiveCur <= LiveLen

\* When recording and no turn is open, live count matches the ghost state at cursor at.
StateMatchesCurrentEntry ==
    (recording /\ ~hasNow) => count = gstates[at + 1].count

\* Issue #649 (HIST-3): a computed explicitly deleted at cursor at must stay
\* deleted on redo and forward travel (fails in v600; passes in pr650a and v610).
DeletedComputedNotResurrected ==
    (recording /\ ~hasNow /\ gstates[at + 1].dbl = Deleted) => live = NoDef

\* Inverse of #649: a computed added via stays() (including after undo) must
\* survive redo and forward travel (passes in v600 and v610; fails in pr650a).
AddedFunctionSurvivesTravel ==
    (recording /\ ~hasNow /\ gstates[at + 1].dbl \in Mults) => live = gstates[at + 1].dbl

\* Full computed consistency across time travel (conjunction of both properties above).
ComputedMatchesHistoryPosition ==
    (recording /\ ~hasNow) =>
        LET exp == IF gstates[at + 1].dbl = Deleted THEN NoDef ELSE gstates[at + 1].dbl
        IN live = exp

\* Reactive live getters agree with (steps, at, Open) in all states.
RecordingConsistent ==
    /\ (~hasNow) => (LiveLen = Len(steps) /\ LiveCur = at
                     /\ LiveCanUndo = (at > 0) /\ LiveCanRedo = (at < Len(steps)))
    /\ Open => (LiveCanUndo /\ ~LiveCanRedo /\ LiveLen = LiveCur)

\* With throttleMs > 0, rapid turns inside an open window join(last) instead of
\* pushing extra steps; committed steps never exceed the number of throttle windows.
ThrottleCoalescesWrites ==
    (ThrottleMs > 0 /\ recording) => Len(steps) <= windows
=============================================================================
