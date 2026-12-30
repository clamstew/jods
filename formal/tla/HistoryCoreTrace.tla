-------------------------- MODULE HistoryCoreTrace --------------------------
(*
 * Trace validation harness for HistoryCore.tla (jods@6.2.1 change-based undo)
 * against recorded JS runs of clamstew/jods dist/history.js.
 *)
EXTENDS Integers, Sequences, HistoryCoreTraceData

CONSTANTS Mode, ThrottleMs, StartActive

VARIABLES
    pc,
    count, live,
    steps, at, hasNow, nowSnap, inThrottle, recording, windows,
    gstates,
    stepCount, lastAction

HC == INSTANCE HistoryCore WITH
    Mode <- Mode,
    MaxCount <- 5,
    MaxEntries <- TraceMaxEntries,
    ThrottleMs <- ThrottleMs,
    MaxSteps <- 60,
    StartActive <- StartActive

ObsLive(obs) == IF obs.dbl = -1 THEN 0 ELSE obs.dbl

MatchesObs(obs) ==
    /\ HC!LiveLen = obs.len
    /\ HC!LiveCur = obs.cur
    /\ HC!LiveCanUndo = obs.canUndo
    /\ HC!LiveCanRedo = obs.canRedo
    /\ count = obs.count
    /\ live = ObsLive(obs)
    /\ lastAction = obs.action

MatchesObsNext(obs) ==
    /\ HC!LiveLen' = obs.len
    /\ HC!LiveCur' = obs.cur
    /\ HC!LiveCanUndo' = obs.canUndo
    /\ HC!LiveCanRedo' = obs.canRedo
    /\ count' = obs.count
    /\ live' = ObsLive(obs)
    /\ lastAction' = obs.action

TraceInit ==
    /\ pc = 1
    /\ HC!Init
    /\ MatchesObs(Trace[1])

\* When a JS observation ran after await sleep(15), queueMicrotask(end) settled
\* any open turn before the next JS operation. Force HC!End before the next step.
TraceSettle ==
    /\ pc < Len(Trace)
    /\ hasNow
    /\ Trace[pc].settled
    /\ HC!End
    /\ UNCHANGED pc

TraceStep ==
    /\ pc < Len(Trace)
    /\ ~(hasNow /\ Trace[pc].settled)
    /\ HC!Next
    /\ pc' = pc + 1
    /\ MatchesObsNext(Trace[pc + 1])

TraceDone ==
    /\ pc = Len(Trace)
    /\ UNCHANGED <<pc, count, live, steps, at, hasNow, nowSnap, inThrottle,
                   recording, windows, gstates, stepCount, lastAction>>

TraceNext == TraceSettle \/ TraceStep \/ TraceDone

\* Trace-completion check used by checkers/trace-validator.mjs: every reachable
\* state has either consumed the whole trace or can still advance along it.
TraceComplete == pc = Len(Trace) \/ ENABLED (TraceSettle \/ TraceStep)

TraceSpec == TraceInit /\ [][TraceNext]_<<pc, count, live, steps, at, hasNow,
    nowSnap, inThrottle, recording, windows, gstates, stepCount, lastAction>>
=============================================================================
