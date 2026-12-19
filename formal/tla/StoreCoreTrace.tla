------------------------- MODULE StoreCoreTrace -------------------------
EXTENDS Integers, Sequences, FiniteSets, StoreCoreTraceData

VARIABLES
    pc,
    val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
    active, busy, deps, globals, subMode, lastSeen, lastAction,
    lastWaveNotified, currentSub, reentrantPending, steps, selfReentered, skipBase, batchChanged

SC == INSTANCE StoreCore WITH
    Keys <- {"a", "b"},
    Vals <- {0, 1},
    Subs <- {"s1", "s2"},
    MaxBatchDepth <- 2,
    MaxSteps <- 20,
    Mode <- "main"

MatchesObs(obs) ==
    /\ val = obs.val
    /\ batchDepth = obs.batchDepth
    /\ active = obs.active
    /\ subMode = obs.subMode
    /\ lastWaveNotified = obs.lastWaveNotified
    /\ ~reentrantPending
    /\ busy = {}
    /\ \A s \in active : lastSeen[s] = obs.lastSeen[s]

MatchesObsNext(obs) ==
    /\ val' = obs.val
    /\ batchDepth' = obs.batchDepth
    /\ active' = obs.active
    /\ subMode' = obs.subMode
    /\ lastWaveNotified' = obs.lastWaveNotified
    /\ ~reentrantPending'
    /\ busy' = {}
    /\ \A s \in active' : lastSeen'[s] = obs.lastSeen[s]

TraceInit ==
    /\ pc = 1
    /\ SC!Init
    /\ MatchesObs(Trace[1])

TraceStep ==
    /\ pc < Len(Trace)
    /\ SC!Next
    /\ pc' = pc + 1
    /\ MatchesObsNext(Trace[pc + 1])

TraceDone ==
    /\ pc = Len(Trace)
    /\ UNCHANGED <<pc, val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
                   active, busy, deps, globals, subMode, lastSeen, lastAction,
                   lastWaveNotified, currentSub, reentrantPending, steps, selfReentered, skipBase, batchChanged>>

TraceNext == TraceStep \/ TraceDone

\* Trace-completion check used by checkers/trace-validator.mjs: every reachable
\* state has either consumed the whole trace or can still take a trace step, so
\* the checker can confirm that pc = Len(Trace) was reached.
TraceComplete == pc = Len(Trace) \/ ENABLED TraceStep

TraceSpec == TraceInit /\ [][TraceNext]_<<pc, val, prevVal, gen, quiet, batchDepth,
    batchDirty, deferralDepth, active, busy, deps, globals, subMode, lastSeen,
    lastAction, lastWaveNotified, currentSub, reentrantPending, steps, selfReentered, skipBase, batchChanged>>
=============================================================================
