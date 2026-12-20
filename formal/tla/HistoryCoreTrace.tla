-------------------------- MODULE HistoryCoreTrace --------------------------
(*
 * Trace validation harness for HistoryCore.tla against recorded JS runs of
 * clamstew/jods dist/history.js.
 *)
EXTENDS Integers, Sequences, HistoryCoreTraceData

CONSTANTS Mode, ThrottleMs, StartActive

VARIABLES
    pc,
    count, live, present, ck,
    entries, cur, recording, lastJson,
    pending, ticks, flushes, ttLock,
    reg, regIdx, trimmed, cleared,
    glog,
    steps, lastAction

HC == INSTANCE HistoryCore WITH
    Mode <- Mode,
    MaxCount <- 5,
    MaxEntries <- TraceMaxEntries,
    ThrottleMs <- ThrottleMs,
    MaxSteps <- 40,
    StartActive <- StartActive

ObsLive(obs) == IF obs.dbl = -1 THEN 0 ELSE obs.dbl

MatchesObs(obs) ==
    /\ entries = obs.entries
    /\ cur = obs.cur
    /\ count = obs.count
    /\ live = ObsLive(obs)
    /\ present = (obs.dbl # -1)
    \* The JS operation that produced this observation ("init" for the first).
    \* Without it, an observation that leaves every observed field unchanged (a
    \* "wait" after travel) could be matched by any model action that also leaves
    \* them unchanged, e.g. Destroy, which would switch recording off.
    /\ lastAction = obs.action

MatchesObsNext(obs) ==
    /\ entries' = obs.entries
    /\ cur' = obs.cur
    /\ count' = obs.count
    /\ live' = ObsLive(obs)
    /\ present' = (obs.dbl # -1)
    /\ lastAction' = obs.action

TraceInit ==
    /\ pc = 1
    /\ HC!Init
    /\ MatchesObs(Trace[1])

\* One model action per JS observation. Observations recorded after the 10 ms
\* isTimeTraveling window has elapsed ("wait" ops in the checker) correspond to
\* the Unlock action; observations after a throttle window elapses ("tick" ops)
\* correspond to Tick.
TraceStep ==
    /\ pc < Len(Trace)
    /\ HC!Next
    /\ pc' = pc + 1
    /\ MatchesObsNext(Trace[pc + 1])

TraceDone ==
    /\ pc = Len(Trace)
    /\ UNCHANGED <<pc, count, live, present, ck, entries, cur, recording, lastJson,
                   pending, ticks, flushes, ttLock, reg, regIdx, trimmed, cleared, glog, steps, lastAction>>

TraceNext == TraceStep \/ TraceDone

\* Trace-completion check used by checkers/trace-validator.mjs: every reachable
\* state has either consumed the whole trace or can still take a trace step, so
\* the checker can confirm that pc = Len(Trace) was reached.
TraceComplete == pc = Len(Trace) \/ ENABLED TraceStep

TraceSpec == TraceInit /\ [][TraceNext]_<<pc, count, live, present, ck, entries, cur,
    recording, lastJson, pending, ticks, flushes, ttLock, reg, regIdx, trimmed, cleared, glog, steps, lastAction>>
=============================================================================
