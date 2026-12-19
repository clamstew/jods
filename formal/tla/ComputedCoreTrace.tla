------------------------- MODULE ComputedCoreTrace -------------------------
EXTENDS Integers, Sequences, FiniteSets, ComputedCoreTraceData

VARIABLES
    pc,
    x, c1Val, c1Dirty, c1SubscribedToX, c2Val, c2Dirty, c2SubscribedToC1,
    inBatch, pendingC1Mark, lastReadC1, lastReadC2, snapC1, snapC2, snapX, steps

CC == INSTANCE ComputedCore WITH
    Vals <- {0, 1, 2},
    MaxSteps <- 20,
    Mode <- "main"

(*
 * Strict observation matching (no -1 wildcard).
 * Fixes independent-review-1 finding where (obs.lastReadC1 = -1 \/ ...)
 * allowed a ReadC2 step to mask a stale lastReadC1.
 *)
MatchesObs(obs) ==
    /\ x = obs.x
    /\ inBatch = obs.inBatch
    /\ lastReadC1 = obs.lastReadC1
    /\ lastReadC2 = obs.lastReadC2

MatchesObsNext(obs) ==
    /\ x' = obs.x
    /\ inBatch' = obs.inBatch
    /\ lastReadC1' = obs.lastReadC1
    /\ lastReadC2' = obs.lastReadC2

TraceInit ==
    /\ pc = 1
    /\ CC!Init
    /\ MatchesObs(Trace[1])

TraceStep ==
    /\ pc < Len(Trace)
    /\ CC!Next
    /\ pc' = pc + 1
    /\ MatchesObsNext(Trace[pc + 1])

TraceDone ==
    /\ pc = Len(Trace)
    /\ UNCHANGED <<pc, x, c1Val, c1Dirty, c1SubscribedToX, c2Val, c2Dirty,
                   c2SubscribedToC1, inBatch, pendingC1Mark, lastReadC1,
                   lastReadC2, snapC1, snapC2, snapX, steps>>

TraceNext == TraceStep \/ TraceDone

\* Trace-completion check used by checkers/trace-validator.mjs: every reachable
\* state has either consumed the whole trace or can still take a trace step, so
\* the checker can confirm that pc = Len(Trace) was reached.
TraceComplete == pc = Len(Trace) \/ ENABLED TraceStep

TraceSpec == TraceInit /\ [][TraceNext]_<<pc, x, c1Val, c1Dirty, c1SubscribedToX,
    c2Val, c2Dirty, c2SubscribedToC1, inBatch, pendingC1Mark, lastReadC1,
    lastReadC2, snapC1, snapC2, snapX, steps>>
=============================================================================
