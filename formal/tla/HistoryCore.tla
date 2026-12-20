---------------------------- MODULE HistoryCore ----------------------------
(*
 * HistoryCore - abstract model of jods time-travel history and the computed
 * definition registry it uses to restore computed() properties.
 *
 * Source (clamstew/jods main @ fc01b76f7a5242e782066f299f113bd97dd44bf7, jods@3.1.0):
 *   - src/history/core.ts      History constructor + store subscriber (32-96),
 *       scheduleCapture (99-114), flushPendingCapture (117-134),
 *       cancelPendingCapture (136-142), captureCurrentState (145-188),
 *       addEntry (190-231), travelTo (236-288),
 *       restoreComputedProperties (295-329), back (334-345),
 *       forward (350-361), clear (380-401), destroy (406-417)
 *   - src/history/computed-registry.ts recordComputedDefinition (64-82),
 *       getComputedDefinition (103-131), getComputedKeys (140-146),
 *       setStoreHistoryIndex (180-185)
 *   - src/core/computed-hooks.ts    registerComputedDefinition (33-39)
 *   - registration call sites: src/core/store/traps/set.ts:43,89; proxy.ts:218
 *
 * Abstraction
 *   One store: data key "count" (0..MaxCount) and ONE root computed slot "dbl".
 *   A computed definition is a multiplier m: reading dbl evaluates m * count.
 *   History entries hold count snapshots (JSON drops computed functions).
 *   One history instance per store.
 *   destroy() unsubscribes and cancels any pending throttle timer, so later
 *   writes are not recorded, while back()/forward()/travelTo() still work.
 *   options.active = false also starts with recording off, but it additionally
 *   disables travelTo (core.ts:241-246 returns early when !this.active);
 *   destroy() leaves active true. Both are modelled through the recording flag,
 *   and Travel is guarded by StartActive, which matches active = false but NOT
 *   destroy() (see limits below).
 *
 * Registry indexes
 *   Stored exactly as in the code: addEntry writes the pre-trim index
 *   (core.ts:214, before trimming at 222-230) and clear() does not touch the
 *   registry.
 *   The fixed mode rebases stored indexes when entries are dropped or cleared.
 *
 * Ghost (specification-only) state
 *   glog  sequence of [idx |-> retained index at assignment, def |-> m] records,
 *         in assignment order, including tombstones ([def |-> NoDef]) for delete
 *         and plain overwrite. GLookup(t) applies the intended versioning rule:
 *         latest record (in assignment order) among those with the greatest
 *         idx <= t; NoDef if none.
 *
 * Mode = "main"          : behaviour of main @ fc01b76f (jods@3.1.0, includes PR #116
 *     throttleMs coalescing, flush on travel/back/forward/clear, cancel on destroy)
 * Mode = "main_25abae0f" : historical main @ 25abae0f, before PR #116 (7a25a6c0),
 *     where throttleMs was stored but ignored (HIST-8)
 * Mode = "main_40597ec"  : historical main @ 40597ec, before the #94-#101 stack
 *     and before PR #116, where a computed assigned inside store.batch() was not
 *     registered (HIST-9) and throttleMs was ignored (HIST-8)
 * Mode = "fixed"         : proposed fixes for the remaining open history bugs
 *   - throttleMs > 0 coalesces writes inside a window (now also in main @ fc01b76f)
 *   - getComputedDefinition: no definitions[0] fallback, latest record wins on
 *     equal index, tombstone recorded on delete
 *   - registry index kept in retained coordinates (rebased on trim and clear)
 *   - restore removes a computed that was not defined at the target index
 *   - computed assigned inside a batch is added to ck and registered
 *
 * Limits and unmodelled behaviour (the model has one primitive top-level data
 * key and one root computed slot, so it cannot express these):
 *   - Nested writes and array mutations (HIST-10): FIXED on main @ fc01b76f
 *     (PR #198 / 04d6d324, jods@3.1.0). The store subscriber compares
 *     store.getState() against the detached lastProcessedState JSON and
 *     captureCurrentState compares against previousEntry.state (deep-cloned),
 *     removing the aliased prevState comparison. Still unmodelled here because
 *     the abstract model has one primitive top-level key.
 *   - Undo/back does not remove keys added after the target entry (HIST-11):
 *     travelTo restores with setState (core.ts:266), and setState only writes
 *     keys present in the snapshot. Top-level deleted keys were restored by
 *     back() in the checks run for HIST-11.
 *   - Plain overwrite of a batch-assigned computed: on main the batch-assigned
 *     computed is registered in ck, so assigning a plain value throws in
 *     traps/set.ts (not modelled; OverwritePlain is guarded by ~ck and is
 *     reachable only in Mode = "main_40597ec").
 *   - History.destroy() still permits back()/forward()/travelTo() because
 *     this.active stays true. This model handles StartActive = FALSE but not
 *     post-destroy travel as a separate flag from recording, except that Travel
 *     is guarded by StartActive rather than recording, so post-destroy travel
 *     is enabled when StartActive = TRUE.
 *   - isTimeTraveling is cleared by setTimeout(..., 10) (core.ts:281-287).
 *     Modelled as boolean ttLock set by Travel and cleared non-deterministically
 *     by Unlock; writes while ttLock = TRUE are not recorded (HIST-1).
 *   - Unmodelled API surface: history.diff(), getCurrentEntry(), canGoBack(),
 *     canGoForward(), debug logging, and multiple history instances on one store.
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Mode,          \* "main", "main_25abae0f", "main_40597ec", or "fixed"
    MaxCount,      \* e.g. 3 or 4
    MaxEntries,    \* e.g. 3 (tests maxEntries trimming)
    ThrottleMs,    \* 0 or > 0
    MaxSteps,      \* step bound
    StartActive    \* TRUE or FALSE (options.active)

NoDef == 0
Mults == {2, 3, 4}
Defs  == {NoDef} \cup Mults

VARIABLES
    count, live, present, ck,
    entries, cur, recording, lastJson,
    pending, ticks, flushes, ttLock,
    reg, regIdx, trimmed, cleared,
    glog,
    steps, lastAction

histVars  == <<entries, cur, recording, lastJson, pending, ticks, flushes, ttLock>>
regVars   == <<reg, regIdx, trimmed, cleared>>
ghostVars == <<glog>>
vars == <<count, live, present, ck, histVars, regVars, ghostVars, steps, lastAction>>

Fixed == Mode = "fixed"

\* PR #116 (7a25a6c0, jods@2.4.0): throttleMs > 0 coalesces rapid writes into a
\* trailing snapshot when the window elapses, flushes on travel/back/forward/clear,
\* and cancels on destroy. Historical modes main_25abae0f and main_40597ec preserve
\* the pre-#116 behaviour where throttleMs was stored but never applied (HIST-8).
ThrottleCoalesced == Mode \in {"main", "fixed"}

\* main @ 40597ec only: a computed assigned inside store.batch() was stored as a
\* plain raw value by the batch branch of setTrap (no ck.add, no history
\* registration), so a later plain overwrite succeeded. Since the #94-#101 stack
\* the set trap registers computed assignments inside a batch exactly like
\* assignments outside a batch (set.ts:86-91).
BatchComputedUnregistered == Mode = "main_40597ec"

\* ---------- registry stamping and lookup ----------
Stamp ==
    IF Fixed THEN (IF cleared THEN 0 ELSE regIdx)
    ELSE regIdx

RECURSIVE ScanBest(_, _, _)
ScanBest(s, i, idx) ==
    IF i > Len(s) THEN 0
    ELSE LET r == ScanBest(s, i + 1, idx) IN
         IF s[i].idx <= idx /\ (r = 0 \/ s[i].idx > s[r].idx
                                \/ (~Fixed /\ s[i].idx = s[r].idx))
         THEN i ELSE r

LookupIn(r, t) ==
    IF Len(r) = 0 THEN NoDef
    ELSE LET b == ScanBest(r, 1, t) IN
         IF b # 0 THEN r[b].def
         ELSE IF Fixed THEN NoDef
         ELSE r[1].def

Lookup(t) == LookupIn(reg, t)

RECURSIVE GScan(_, _, _)
GScan(s, i, idx) ==
    IF i > Len(s) THEN 0
    ELSE LET r == GScan(s, i + 1, idx) IN
         IF s[i].idx <= idx /\ (r = 0 \/ s[i].idx > s[r].idx) THEN i ELSE r

GLookupIn(lg, t) ==
    IF Len(lg) = 0 THEN NoDef
    ELSE LET b == GScan(lg, 1, t) IN IF b = 0 THEN NoDef ELSE lg[b].def

GLookup(t) == GLookupIn(glog, t)

ShiftLog(lg, k) == [i \in 1..Len(lg) |-> [idx |-> (IF lg[i].idx - k < 0 THEN 0 ELSE lg[i].idx - k), def |-> lg[i].def]]
CutLog(lg, k) == SelectSeq(lg, LAMBDA r : r.idx <= k)

\* ---------- init ----------
Init ==
    /\ count = 1
    /\ live = NoDef
    /\ present = FALSE
    /\ ck = FALSE
    /\ entries = IF StartActive THEN <<1>> ELSE <<>>
    /\ cur = IF StartActive THEN 0 ELSE -1
    /\ recording = StartActive
    /\ lastJson = IF StartActive THEN 1 ELSE -1
    /\ pending = FALSE
    /\ ticks = 0
    /\ flushes = 0
    /\ ttLock = FALSE
    /\ reg = <<>>
    /\ regIdx = 0
    /\ trimmed = FALSE
    /\ cleared = FALSE
    /\ glog = <<>>
    /\ steps = 0
    /\ lastAction = "init"

Guard == steps < MaxSteps

NoRecord == UNCHANGED <<entries, cur, trimmed, regIdx, lastJson, cleared, reg>>

\* addEntry for new count value v (core.ts:190-231)
RecordEntry(v) ==
    LET trunc  == cur < Len(entries) - 1
        keep   == IF trunc THEN cur + 1 ELSE Len(entries)
        e1 == Append(SubSeq(entries, 1, keep), v)
        over == Len(e1) > MaxEntries
        drop == Len(e1) - MaxEntries
        newE == IF over THEN SubSeq(e1, drop + 1, Len(e1)) ELSE e1
    IN  /\ entries' = newE
        /\ cur'     = Len(newE) - 1
        /\ trimmed' = (trimmed \/ over)
        \* core.ts:214 setStoreHistoryIndex(store, currentIndex) runs BEFORE trimming
        \* (core.ts:222-230), so on main the registry keeps the pre-trim index.
        /\ regIdx'  = IF Fixed THEN Len(newE) - 1 ELSE Len(e1) - 1
        /\ lastJson' = v
        /\ cleared' = FALSE
        /\ reg' = LET cutR == IF Fixed /\ trunc THEN CutLog(reg, cur) ELSE reg
                  IN IF Fixed /\ over THEN ShiftLog(cutR, drop) ELSE cutR
        /\ glog' = LET cut == IF trunc THEN CutLog(glog, cur) ELSE glog
                   IN IF over THEN ShiftLog(cut, drop) ELSE cut

\* Whether flushPendingCapture() (core.ts:117-134) will append a new entry:
\* pending must be set, recording must still be active (unsubscribe !== null),
\* and the live store state must differ from the last stored entry (core.ts:169-178).
DoFlush ==
    /\ ThrottleCoalesced
    /\ pending
    /\ recording
    /\ (cur < 0 \/ count # entries[cur + 1])

\* Pure post-flush snapshot of history/registry/ghost state used by Travel/Back/Forward/Clear.
FlushTrunc   == cur < Len(entries) - 1
FlushKeep    == IF FlushTrunc THEN cur + 1 ELSE Len(entries)
FlushE1      == Append(SubSeq(entries, 1, FlushKeep), count)
FlushOver    == Len(FlushE1) > MaxEntries
FlushDrop    == Len(FlushE1) - MaxEntries
FlushEntries == IF DoFlush THEN (IF FlushOver THEN SubSeq(FlushE1, FlushDrop + 1, Len(FlushE1)) ELSE FlushE1) ELSE entries
FlushCur     == IF DoFlush THEN Len(FlushEntries) - 1 ELSE cur
FlushTrimmed == IF DoFlush THEN (trimmed \/ FlushOver) ELSE trimmed
FlushCleared == IF DoFlush THEN FALSE ELSE cleared
FlushRegIdx  == IF DoFlush THEN (IF Fixed THEN Len(FlushEntries) - 1 ELSE Len(FlushE1) - 1) ELSE regIdx
FlushReg     == IF DoFlush
                THEN LET cutR == IF Fixed /\ FlushTrunc THEN CutLog(reg, cur) ELSE reg
                     IN IF Fixed /\ FlushOver THEN ShiftLog(cutR, FlushDrop) ELSE cutR
                ELSE reg
FlushGlog    == IF DoFlush
                THEN LET cut == IF FlushTrunc THEN CutLog(glog, cur) ELSE glog
                     IN IF FlushOver THEN ShiftLog(cut, FlushDrop) ELSE cut
                ELSE glog

\* s.count = v
Write(v) ==
    /\ Guard
    /\ v # count
    /\ count' = v
    /\ IF ttLock THEN
           \* core.ts:67-72: subscriber returns early while isTimeTraveling, so the
           \* write is not recorded and lastProcessedState is not updated.
           /\ UNCHANGED <<pending>>
           /\ NoRecord
       ELSE IF recording /\ ThrottleMs > 0 /\ ThrottleCoalesced THEN
           \* core.ts:90-94 + scheduleCapture (99-114): subscriber updates
           \* lastProcessedState when state changed and marks throttlePending.
           IF v # lastJson THEN
               /\ pending' = TRUE
               /\ lastJson' = v
               /\ UNCHANGED <<entries, cur, trimmed, regIdx, cleared, reg>>
           ELSE
               /\ UNCHANGED <<pending>>
               /\ NoRecord
       ELSE
           /\ IF recording /\ v # lastJson THEN RecordEntry(v) ELSE NoRecord
           /\ pending' = FALSE
    /\ steps' = steps + 1
    /\ lastAction' = "write"
    /\ IF ~ttLock /\ recording /\ v # lastJson /\ ~(ThrottleMs > 0 /\ ThrottleCoalesced)
       THEN TRUE
       ELSE UNCHANGED <<glog, reg>>
    /\ UNCHANGED <<live, present, ck, recording, ticks, flushes, ttLock>>

\* throttle window elapses -> flushPendingCapture() (core.ts:110-134)
Tick ==
    /\ Guard
    /\ ThrottleMs > 0
    /\ ticks' = ticks + 1
    /\ IF DoFlush
       THEN /\ RecordEntry(count)
            /\ flushes' = flushes + 1
       ELSE /\ NoRecord
            /\ UNCHANGED <<glog, reg, flushes>>
    /\ pending' = FALSE
    /\ steps' = steps + 1
    /\ lastAction' = "tick"
    /\ UNCHANGED <<count, live, present, ck, recording, ttLock>>

\* A definition/presence change made while at the current entry belongs to it.
GhostHere(d) ==
    glog' = Append(glog, [idx |-> (IF cur >= 0 THEN cur ELSE 0), def |-> d])

\* s.dbl = computed(() => m * count) outside a batch
AssignComputed(m) ==
    /\ Guard
    /\ live' = m
    /\ present' = TRUE
    /\ ck' = TRUE
    /\ reg' = Append(reg, [def |-> m, idx |-> Stamp])
    /\ GhostHere(m)
    /\ steps' = steps + 1
    /\ lastAction' = "assignComputed"
    /\ UNCHANGED <<count, histVars, regIdx, trimmed, cleared>>

\* s.batch(() => { s.dbl = computed(() => m * count) })
AssignComputedInBatch(m) ==
    /\ Guard
    /\ live' = m
    /\ present' = TRUE
    /\ IF BatchComputedUnregistered
       THEN /\ ck' = FALSE
            /\ UNCHANGED reg
       ELSE /\ ck' = TRUE
            /\ reg' = Append(reg, [def |-> m, idx |-> Stamp])
    /\ GhostHere(m)
    /\ steps' = steps + 1
    /\ lastAction' = "assignComputedInBatch"
    /\ UNCHANGED <<count, histVars, regIdx, trimmed, cleared>>

\* s.dbl = 5 when the slot holds a computed that is not registered in ck
\* (only reachable in historical Mode = "main_40597ec" after a batched computed assignment)
OverwritePlain ==
    /\ Guard
    /\ present
    /\ ~ck
    /\ live' = NoDef
    /\ present' = FALSE
    /\ IF ~ttLock /\ recording /\ ~(ThrottleMs > 0 /\ ThrottleCoalesced)
       THEN /\ LET trunc  == cur < Len(entries) - 1
                   keep   == IF trunc THEN cur + 1 ELSE Len(entries)
                   e1     == Append(SubSeq(entries, 1, keep), count)
                   over   == Len(e1) > MaxEntries
                   drop   == Len(e1) - MaxEntries
                   newE   == IF over THEN SubSeq(e1, drop + 1, Len(e1)) ELSE e1
               IN /\ entries' = newE
                  /\ cur'     = Len(newE) - 1
                  /\ trimmed' = (trimmed \/ over)
                  /\ regIdx'  = IF Fixed THEN Len(newE) - 1 ELSE Len(e1) - 1
                  /\ lastJson' = count
                  /\ cleared' = FALSE
                  /\ reg' = LET cutR == IF Fixed /\ trunc THEN CutLog(reg, cur) ELSE reg
                            IN IF Fixed /\ over THEN ShiftLog(cutR, drop) ELSE cutR
            /\ pending' = FALSE
            /\ LET trunc  == cur < Len(entries) - 1
                   keep   == IF trunc THEN cur + 1 ELSE Len(entries)
                   e1     == Append(SubSeq(entries, 1, keep), count)
                   over   == Len(e1) > MaxEntries
                   drop   == Len(e1) - MaxEntries
                   cut    == IF trunc THEN CutLog(glog, cur) ELSE glog
                   kept   == IF over THEN ShiftLog(cut, drop) ELSE cut
               IN glog' = Append(kept, [idx |-> Len(e1) - 1 - (IF over THEN drop ELSE 0), def |-> NoDef])
       ELSE /\ NoRecord
            /\ pending' = (pending \/ (recording /\ ~ttLock /\ ThrottleMs > 0 /\ ThrottleCoalesced))
            /\ GhostHere(NoDef)
            /\ UNCHANGED reg
    /\ steps' = steps + 1
    /\ lastAction' = "overwritePlain"
    /\ UNCHANGED <<count, ck, recording, ticks, flushes, ttLock>>

\* delete s.dbl
DeleteComputed ==
    /\ Guard
    /\ present
    /\ live' = NoDef
    /\ present' = FALSE
    /\ ck' = FALSE
    /\ IF Fixed
       THEN reg' = Append(reg, [def |-> NoDef, idx |-> Stamp])
       ELSE UNCHANGED reg
    /\ GhostHere(NoDef)
    /\ steps' = steps + 1
    /\ lastAction' = "deleteComputed"
    /\ UNCHANGED <<count, histVars, regIdx, trimmed, cleared>>

\* travelTo(target) (core.ts:236-288) + restoreComputedProperties (295-329)
\* Calls flushPendingCapture() first (core.ts:239) so pending throttled writes
\* become a real entry before navigating.
Travel(t) ==
    /\ Guard
    /\ StartActive
    /\ t >= 0
    /\ t < Len(FlushEntries)
    /\ t # FlushCur
    /\ entries' = FlushEntries
    /\ count' = FlushEntries[t + 1]
    /\ lastJson' = FlushEntries[t + 1]
    /\ cur' = t
    /\ regIdx' = t
    /\ trimmed' = FlushTrimmed
    /\ cleared' = FlushCleared
    /\ reg' = FlushReg
    /\ glog' = FlushGlog
    /\ LET l == LookupIn(FlushReg, t) IN
       IF Fixed
       THEN /\ live' = l
            /\ present' = (l # NoDef)
            /\ ck' = (l # NoDef)
       ELSE \* main only assigns when a definition is returned; never removes
            /\ live' = IF l # NoDef THEN l ELSE live
            /\ present' = IF l # NoDef THEN TRUE ELSE present
            /\ ck' = IF l # NoDef THEN TRUE ELSE ck
    /\ pending' = FALSE
    /\ flushes' = IF DoFlush THEN flushes + 1 ELSE flushes
    \* core.ts:253 isTimeTraveling = true; core.ts:281-287 resets it in setTimeout(.., 10),
    \* so writes in the next ~10 ms are ignored by the history subscriber.
    /\ ttLock' = TRUE
    /\ steps' = steps + 1
    /\ lastAction' = "travel"
    /\ UNCHANGED <<recording, ticks>>

Back    == FlushCur > 0 /\ Travel(FlushCur - 1)
Forward == Travel(FlushCur + 1)

\* The 10 ms isTimeTraveling window ends (core.ts:281-287).
Unlock ==
    /\ Guard
    /\ ttLock
    /\ ttLock' = FALSE
    /\ steps' = steps + 1
    /\ lastAction' = "unlock"
    /\ UNCHANGED <<count, live, present, ck, entries, cur, recording, lastJson, pending, ticks, flushes, regVars, ghostVars>>

\* clear() (core.ts:380-401): flushes pending throttled capture first (core.ts:383)
\* so the kept entry matches the live store, then keeps only the current entry.
Clear ==
    /\ Guard
    /\ FlushCur >= 0
    /\ entries' = <<FlushEntries[FlushCur + 1]>>
    /\ cur' = 0
    /\ trimmed' = FlushTrimmed
    /\ lastJson' = IF DoFlush THEN count ELSE lastJson
    /\ pending' = FALSE
    /\ flushes' = IF DoFlush THEN flushes + 1 ELSE flushes
    /\ glog' = IF GLookupIn(FlushGlog, FlushCur) # NoDef
               THEN <<[idx |-> 0, def |-> GLookupIn(FlushGlog, FlushCur)]>>
               ELSE <<>>
    /\ IF Fixed
       THEN /\ regIdx' = 0
            /\ cleared' = TRUE
            /\ reg' = [i \in 1..Len(FlushReg) |-> [idx |-> 0, def |-> FlushReg[i].def]]
       ELSE /\ regIdx' = FlushRegIdx
            /\ cleared' = FlushCleared
            /\ reg' = FlushReg
    /\ steps' = steps + 1
    /\ lastAction' = "clear"
    /\ UNCHANGED <<count, live, present, ck, recording, ticks, ttLock>>

\* destroy() (core.ts:406-417): cancels any pending throttle timer and unsubscribes
\* (unlike active = false, travel still works afterwards).
Destroy ==
    /\ Guard
    /\ recording
    /\ recording' = FALSE
    /\ pending' = FALSE
    /\ steps' = steps + 1
    /\ lastAction' = "destroy"
    /\ UNCHANGED <<count, live, present, ck, entries, cur, lastJson, ticks, flushes, ttLock, regVars, ghostVars>>

Next ==
    \/ \E v \in 0..MaxCount : Write(v)
    \/ \E m \in Mults : AssignComputed(m)
    \/ \E m \in Mults : AssignComputedInBatch(m)
    \/ OverwritePlain
    \/ DeleteComputed
    \/ Back
    \/ Forward
    \/ \E t \in 0..(MaxSteps + 2) : Travel(t)
    \/ Clear
    \/ Destroy
    \/ Tick
    \/ Unlock

Spec == Init /\ [][Next]_vars

\* ---------- invariants ----------
TypeOK ==
    /\ count \in 0..MaxCount
    /\ live \in Defs
    /\ present \in BOOLEAN
    /\ ck \in BOOLEAN
    /\ cur \in -1..(Len(entries) - 1)

\* (~pending excludes the intended coalescing delay while a throttle window is open)
StateMatchesCurrentEntry ==
    (recording /\ cur >= 0 /\ ~pending) => count = entries[cur + 1]

\* After time travel the computed slot holds what was live at that entry.
ComputedMatchesHistoryPosition ==
    /\ cur >= 0
    /\ lastAction = "travel"
    => /\ live = GLookup(cur)
       /\ present = (GLookup(cur) # NoDef)

\* Outside throttling, every recorded change is an entry (sanity).
RecordingConsistent ==
    (recording /\ ThrottleMs = 0 /\ cur >= 0) => lastJson = count

\* #116: with throttleMs > 0, rapid writes inside an open window do not each
\* create an entry; recorded entries never exceed the initial entry plus the
\* number of completed window flushes (timer ticks or navigation/clear flushes).
ThrottleCoalescesWrites ==
    (ThrottleMs > 0 /\ recording) => Len(entries) <= 1 + flushes
=============================================================================
