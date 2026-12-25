------------------------- MODULE MultiStoreBatchTrace -------------------------
EXTENDS Integers, Sequences, FiniteSets, MultiStoreBatchTraceData

VARIABLES
    pc,
    val, quiet, prevQuiet, touched, lastSeen, batchStack, deferralDepth, leaked, ops

MSB == INSTANCE MultiStoreBatch WITH
    Stores <- {"A", "B"},
    Vals <- {0, 1},
    MaxStackDepth <- 2,
    MaxOps <- 20,
    Mode <- "main"

MatchesObs(obs) ==
    /\ val = obs.val
    /\ lastSeen = obs.lastSeen
    /\ batchStack = obs.batchStack

MatchesObsNext(obs) ==
    /\ val' = obs.val
    /\ lastSeen' = obs.lastSeen
    /\ batchStack' = obs.batchStack

TraceInit ==
    /\ pc = 1
    /\ MSB!Init
    /\ MatchesObs(Trace[1])

TraceStep ==
    /\ pc < Len(Trace)
    /\ MSB!Next
    /\ pc' = pc + 1
    /\ MatchesObsNext(Trace[pc + 1])

TraceDone ==
    /\ pc = Len(Trace)
    /\ UNCHANGED <<pc, val, quiet, prevQuiet, touched, lastSeen, batchStack, deferralDepth, leaked, ops>>

TraceNext == TraceStep \/ TraceDone

\* Trace-completion check used by checkers/trace-validator.mjs: every reachable
\* state has either consumed the whole trace or can still take a trace step, so
\* the checker can confirm that pc = Len(Trace) was reached.
TraceComplete == pc = Len(Trace) \/ ENABLED TraceStep

TraceSpec == TraceInit /\ [][TraceNext]_<<pc, val, quiet, prevQuiet, touched, lastSeen, batchStack, deferralDepth, leaked, ops>>
=============================================================================
