------------------------------- MODULE LazyCore -------------------------------
(* A specification, written before the code, of a reactive core that tracks    *)
(* dependencies per path with version counters and lazy recomputation (the     *)
(* design of Preact Signals): writes only mark and enqueue, computed values    *)
(* are recomputed when read and only if a dependency's version moved, effects  *)
(* run at the end of the outermost batch.                                      *)
(*                                                                             *)
(* The graph is fixed and small, but has every shape that matters:             *)
(*   sources   a, b  (two children of one object o), s (a 0/1 switch)          *)
(*             o     the object read as a whole: it changes with any child     *)
(*   computed  c1 = IF s = 1 THEN a ELSE b      dynamic dependencies           *)
(*             c2 = c1 + a                      diamond on a (glitch detector) *)
(*             c3 = IF c1 > 0 THEN 1 ELSE 0     equal-value cutoff             *)
(*   effects   e1 reads c2; disposes e2 when it sees c2 >= KillAt (KillAt > 0) *)
(*             e2 reads c3                                                     *)
(*             e3 reads o as a whole; writes s := 0 when a >= 2 (Feedback)     *)
(*                                                                             *)
(* One step is one user call (set, begin, end, read a computed, dispose) or    *)
(* one effect taken from the queue during a flush.  Everything inside a step   *)
(* is synchronous JS and is written as functions on the record m.              *)
(* checkers/replay-core.mjs replays every transition against                   *)
(* @preact/signals-core, and can do the same for a jods core through a small   *)
(* adapter.                                                                    *)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
  Effects,    \* subset of {"e1", "e2", "e3"}
  MaxVal,     \* a and b range over 0..MaxVal
  MaxOps,     \* bound on user calls
  MaxDepth,   \* bound on batch nesting (0 = no batches)
  KillAt,     \* see e1 (0 = never)
  Feedback,   \* see e3
  Order,      \* "preact": newest subscriber is notified first, queue is a stack; "fifo": subscription order
  Mut         \* "none", or the name of the one rule to break (see the bottom of this file)

VARIABLES m, nops, act
vars == <<m, nops, act>>

Srcs  == {"a", "b", "s"}
Comps == {"c1", "c2", "c3"}
Nodes == Srcs \cup {"o"} \cup Comps
IsComp(n) == n \in Comps
IsEff(n)  == n \in {"e1", "e2", "e3"}

InSeq(x, sq)  == \E i \in DOMAIN sq : sq[i] = x
Remove(sq, x) == SelectSeq(sq, LAMBDA y : y # x)
NodesOf(sq)   == {sq[i].n : i \in DOMAIN sq}
SrcSeq(mm, t) == [i \in DOMAIN mm.src[t] |-> mm.src[t][i].n]

\* What each node denotes, straight from the source values
T1(mm) == IF mm.val["s"] = 1 THEN mm.val["a"] ELSE mm.val["b"]
T2(mm) == T1(mm) + mm.val["a"]
T3(mm) == IF T1(mm) > 0 THEN 1 ELSE 0
TO(mm) == mm.val["a"] * 10 + mm.val["b"]
TruthC(mm, c) == CASE c = "c1" -> T1(mm) [] c = "c2" -> T2(mm) [] c = "c3" -> T3(mm)
TruthE(mm, e) == CASE e = "e1" -> T2(mm) [] e = "e2" -> T3(mm) [] e = "e3" -> TO(mm)

RECURSIVE Sub(_, _, _), SubAll(_, _, _), Unsub(_, _, _), UnsubAll(_, _, _),
          Notify(_, _), NotifyAll(_, _), Refresh(_, _), Needs(_, _, _), Eval(_, _), Rd(_, _, _)

\* t starts listening to n.  A computed listens to its own sources only
\* while something listens to it.
Sub(mm, n, t) ==
  IF InSeq(t, mm.tg[n]) THEN mm ELSE
  LET m1 == IF IsComp(n) /\ mm.tg[n] = <<>>
              THEN SubAll([mm EXCEPT !.cout[n] = TRUE], SrcSeq(mm, n), n)
              ELSE mm
  IN  [m1 EXCEPT !.tg[n] = IF Order = "preact" THEN <<t>> \o @ ELSE Append(@, t)]
SubAll(mm, ns, t) == IF ns = <<>> THEN mm ELSE SubAll(Sub(mm, Head(ns), t), Tail(ns), t)

\* t stops listening to n; a computed nobody listens to lets go of its sources
Unsub(mm, n, t) ==
  IF ~InSeq(t, mm.tg[n]) THEN mm ELSE
  LET m1 == [mm EXCEPT !.tg[n] = Remove(@, t)]
  IN  IF IsComp(n) /\ m1.tg[n] = <<>> THEN UnsubAll(m1, SrcSeq(m1, n), n) ELSE m1
UnsubAll(mm, ns, t) == IF ns = <<>> THEN mm ELSE UnsubAll(Unsub(mm, Head(ns), t), Tail(ns), t)

\* Push phase: mark computeds outdated, enqueue effects, each at most once
Notify(mm, t) ==
  IF IsComp(t)
    THEN IF mm.cnot[t] THEN mm
         ELSE NotifyAll([mm EXCEPT !.cnot[t] = TRUE,
                                   !.cout[t] = IF Mut = "noOutdated" THEN @ ELSE TRUE], mm.tg[t])
    ELSE IF mm.enot[t] /\ Mut # "dupQueue" THEN mm
         ELSE [mm EXCEPT !.enot[t] = TRUE,
                         !.queue = IF Order = "preact" THEN <<t>> \o @ ELSE Append(@, t)]
NotifyAll(mm, ts) == IF ts = <<>> THEN mm ELSE NotifyAll(Notify(mm, Head(ts)), Tail(ts))

\* A write: bump the version of the path and of the object that owns it.
\* The first write to a path inside a user batch remembers what it replaced.
SetRaw(mm, x, v, user) ==
  LET m0 == IF user /\ mm.depth > 0 /\ ~mm.snap[x].on
              THEN [mm EXCEPT !.snap[x] = [on |-> TRUE, val |-> mm.val[x], ver |-> mm.ver[x]]]
              ELSE mm
  IN  NotifyAll([m0 EXCEPT !.val[x] = v, !.ver[x] = @ + 1, !.gv = @ + 1], m0.tg[x])
Set(mm, x, v, user) ==
  IF mm.val[x] = v THEN mm ELSE
  LET m1 == SetRaw(mm, x, v, user)
  IN  IF x \in {"a", "b"} /\ Mut # "noParentBump" THEN SetRaw(m1, "o", TO(m1), user) ELSE m1

\* End of the outermost batch: a path that is back at its pre-batch value
\* did not change, so listeners that last saw the pre-batch version are
\* moved to the current one and will not re-run for it.
NoSnap == [n \in Srcs \cup {"o"} |-> [on |-> FALSE, val |-> 0, ver |-> 0]]
Reverted(mm, n) == n \in DOMAIN mm.snap /\ mm.snap[n].on /\ mm.val[n] = mm.snap[n].val
Reconcile(mm) ==
  IF Mut = "noReconcile" THEN [mm EXCEPT !.snap = NoSnap] ELSE
  [mm EXCEPT !.snap = NoSnap,
             !.src = [t \in DOMAIN mm.src |->
                        [i \in DOMAIN mm.src[t] |->
                           LET d == mm.src[t][i] IN
                           IF Reverted(mm, d.n) /\ InSeq(t, mm.tg[d.n]) /\ d.v = mm.snap[d.n].ver
                             THEN [n |-> d.n, v |-> mm.ver[d.n]] ELSE d]]]

\* Pull phase: make computed c current
Refresh(mm, c) ==
  LET m0 == [mm EXCEPT !.cnot[c] = FALSE] IN
  \* listened to and not marked: nothing can have changed
  IF ~m0.cout[c] /\ (m0.tg[c] # <<>> \/ (Mut = "trustCache" /\ m0.ver[c] > 0)) THEN m0
  ELSE LET m1 == [m0 EXCEPT !.cout[c] = FALSE] IN
    \* nothing anywhere was written since the last check
    IF m1.cglob[c] = m1.gv THEN m1
    ELSE LET m2 == [m1 EXCEPT !.cglob[c] = m1.gv] IN
      IF m2.ver[c] > 0
        THEN LET r == Needs(m2, c, 1) IN IF r.yes THEN Eval(r.m, c) ELSE r.m
        ELSE Eval(m2, c)

\* Did any source of t move since t last ran?  Sources are checked in the
\* order t read them, refreshing computed sources on the way.
Needs(mm, t, i) ==
  IF i > Len(mm.src[t]) THEN [yes |-> FALSE, m |-> mm]
  ELSE LET n == mm.src[t][i].n
           sv == mm.src[t][i].v IN
    IF mm.ver[n] # sv THEN [yes |-> TRUE, m |-> mm]
    ELSE LET r == IF IsComp(n) THEN Refresh(mm, n) ELSE mm IN
      IF r.ver[n] # sv THEN [yes |-> TRUE, m |-> r] ELSE Needs(r, t, i + 1)

\* t reads n while running: subscribe if n is a new dependency, bring n up
\* to date, remember the version seen
Rd(st, t, n) ==
  LET mm == st.m
      known == n \in NodesOf(st.acc)
      old == n \in NodesOf(mm.src[t])
      listening == IsEff(t) \/ mm.tg[t] # <<>>
      m1 == IF ~known /\ ~old /\ listening /\ ~(Mut = "noRetrack" /\ mm.src[t] # <<>>)
              THEN Sub(mm, n, t) ELSE mm
      m2 == IF IsComp(n) THEN Refresh(m1, n) ELSE m1
  IN  [m |-> m2, acc |-> IF known THEN st.acc ELSE Append(st.acc, [n |-> n, v |-> m2.ver[n]])]

\* End of a run of t: drop the dependencies it no longer read
Finish(st, t) ==
  LET dropped == SelectSeq(SrcSeq(st.m, t), LAMBDA n : n \notin NodesOf(st.acc))
      m1 == IF Mut = "leakSub" THEN st.m ELSE UnsubAll(st.m, dropped, t)
  IN  [m1 EXCEPT !.src[t] = st.acc]

Commit(mm, c, v) ==
  [mm EXCEPT !.cval[c] = v,
             !.ver[c] = IF mm.cval[c] # v \/ mm.ver[c] = 0 THEN @ + 1 ELSE @,
             !.evald = Append(@, c)]

Eval(mm, c) ==
  LET s0 == [m |-> mm, acc |-> <<>>] IN
  CASE c = "c1" ->
         LET s1 == Rd(s0, c, "s")
             s2 == Rd(s1, c, IF s1.m.val["s"] = 1 THEN "a" ELSE "b")
         IN  Commit(Finish(s2, c), c, IF s2.m.val["s"] = 1 THEN s2.m.val["a"] ELSE s2.m.val["b"])
    [] c = "c2" ->
         LET s1 == Rd(s0, c, "c1")
             s2 == Rd(s1, c, "a")
         IN  Commit(Finish(s2, c), c, s2.m.cval["c1"] + s2.m.val["a"])
    [] c = "c3" ->
         LET s1 == Rd(s0, c, "c1")
         IN  Commit(Finish(s1, c), c, IF s1.m.cval["c1"] > 0 THEN 1 ELSE 0)

Dispose(mm, e) ==
  IF Mut = "zombie"
    THEN [UnsubAll(mm, SrcSeq(mm, e), e) EXCEPT !.dead[e] = TRUE]
    ELSE [UnsubAll(mm, SrcSeq(mm, e), e) EXCEPT !.dead[e] = TRUE, !.src[e] = <<>>]

\* Effect e has just read value v; `truth` is what it should have read.
\* m.bad collects every rule this run broke.
Observe(mm, e, v, truth) ==
  [mm EXCEPT !.seen[e] = v,
             !.log = Append(@, <<e, v>>),
             !.ranGen = @ \cup {e},
             !.bad = @ \cup (IF v # truth THEN {"glitch"} ELSE {})
                       \cup (IF mm.seen[e] = v THEN {"spurious"} ELSE {})
                       \cup (IF mm.dead[e] THEN {"deadrun"} ELSE {})
                       \cup (IF e \in mm.ranGen THEN {"twice"} ELSE {})]

Run(mm, e) ==
  LET s0 == [m |-> mm, acc |-> <<>>] IN
  CASE e = "e1" ->
         LET s1 == Rd(s0, e, "c2")
             v == s1.m.cval["c2"]
             m1 == Observe(s1.m, e, v, T2(s1.m))
             m2 == IF KillAt > 0 /\ v >= KillAt /\ "e2" \in Effects /\ ~m1.dead["e2"]
                     THEN Dispose(m1, "e2") ELSE m1
         IN  Finish([m |-> m2, acc |-> s1.acc], e)
    [] e = "e2" ->
         LET s1 == Rd(s0, e, "c3")
             v == s1.m.cval["c3"]
         IN  Finish([m |-> Observe(s1.m, e, v, T3(s1.m)), acc |-> s1.acc], e)
    [] e = "e3" ->
         LET s1 == Rd(s0, e, "o")
             m1 == Observe(s1.m, e, s1.m.val["o"], TO(s1.m))
             m2 == IF Feedback /\ m1.val["a"] >= 2 THEN Set(m1, "s", 0, FALSE) ELSE m1
         IN  Finish([m |-> m2, acc |-> s1.acc], e)

Fresh ==
  [val |-> [x \in Srcs \cup {"o"} |-> 0], snap |-> NoSnap, ver |-> [n \in Nodes |-> 0], gv |-> 1,
   cval |-> [c \in Comps |-> 0], cglob |-> [c \in Comps |-> 0],
   cout |-> [c \in Comps |-> FALSE], cnot |-> [c \in Comps |-> FALSE],
   src |-> [t \in Comps \cup Effects |-> <<>>], tg |-> [n \in Nodes |-> <<>>],
   enot |-> [e \in Effects |-> FALSE], dead |-> [e \in Effects |-> FALSE],
   seen |-> [e \in Effects |-> 99],   \* 99 = has not run yet
   queue |-> <<>>, cur |-> <<>>, depth |-> 0, ranGen |-> {}, bad |-> {},
   log |-> <<>>, evald |-> <<>>, rd |-> <<>>]

\* Creating an effect runs it once
RECURSIVE Create(_, _)
Create(mm, es) == IF es = <<>> THEN mm ELSE Create(Run(mm, Head(es)), Tail(es))
EffSeq == SelectSeq(<<"e1", "e2", "e3">>, LAMBDA e : e \in Effects)

Init ==
  /\ m = [Create(Fresh, EffSeq) EXCEPT !.ranGen = {}]
  /\ nops = 0
  /\ act = <<"Init">>

Busy(mm) == mm.depth = 0 /\ (mm.cur # <<>> \/ mm.queue # <<>>)
Idle(mm) == mm.depth = 0 /\ ~Busy(mm)
Clear(mm) == [mm EXCEPT !.log = <<>>, !.evald = <<>>, !.rd = <<>>]

User(a) == ~Busy(m) /\ nops < MaxOps /\ nops' = nops + 1 /\ act' = a

SetSrc(x, v) ==
  /\ v # m.val[x] /\ User(<<"Set", x, v>>)
  /\ LET m1 == Set(Clear(m), x, v, TRUE)
     IN  m' = IF Mut = "eager" THEN Refresh(Refresh(Refresh(m1, "c1"), "c2"), "c3") ELSE m1
Begin == m.depth < MaxDepth /\ User(<<"Begin">>) /\ m' = [Clear(m) EXCEPT !.depth = @ + 1]
End ==
  /\ m.depth > 0 /\ User(<<"End">>)
  /\ LET m1 == [Clear(m) EXCEPT !.depth = @ - 1]
     IN  m' = IF m1.depth = 0 THEN Reconcile(m1) ELSE m1
\* An untracked read of a computed, at any time, also in the middle of a batch
ReadC(c) ==
  /\ User(<<"Read", c>>)
  /\ LET m1 == Refresh(Clear(m), c) IN
     m' = [m1 EXCEPT !.rd = <<m1.cval[c]>>,
                     !.bad = @ \cup (IF m1.cval[c] # TruthC(m1, c) THEN {"glitch"} ELSE {})]
Kill(e) == ~m.dead[e] /\ User(<<"Dispose", e>>) /\ m' = Dispose(Clear(m), e)

\* Flush: take the next queued effect; effects queued meanwhile wait for the
\* next generation
FlushStep ==
  /\ Busy(m)
  /\ LET g == IF m.cur = <<>> THEN [m EXCEPT !.cur = m.queue, !.queue = <<>>, !.ranGen = {}] ELSE m
         e == Head(g.cur)
         m1 == [g EXCEPT !.cur = Tail(@), !.enot[e] = FALSE]
     IN  m' = IF m1.dead[e] /\ Mut # "zombie" THEN m1
              ELSE IF Mut \in {"noCutoff", "dupQueue"} THEN Run(m1, e)
              ELSE LET r == Needs(m1, e, 1) IN IF r.yes THEN Run(r.m, e) ELSE r.m
  /\ UNCHANGED nops
  /\ act' = <<"Flush">>

Next ==
  \/ \E x \in {"a", "b"}, v \in 0..MaxVal : SetSrc(x, v)
  \/ \E v \in 0..1 : SetSrc("s", v)
  \/ Begin \/ End \/ FlushStep
  \/ \E c \in Comps : ReadC(c)
  \/ \E e \in Effects : Kill(e)

Spec == Init /\ [][Next]_vars
-------------------------------------------------------------------------------
Live(e) == e \in Effects /\ ~m.dead[e]

\* Glitch freedom: every value an effect or a caller reads from a computed
\* is the value its formula gives for the current sources.
GlitchFree == "glitch" \notin m.bad

\* No missed update: once the queue is empty, every live effect has seen the
\* current value of what it reads.
NoMissedUpdate == Idle(m) => \A e \in Effects : Live(e) => m.seen[e] = TruthE(m, e)

\* No lost subscription: everything a live effect (or a listened-to
\* computed) last read still notifies it.
NoLostSubscription ==
  /\ \A e \in Effects : Live(e) => \A n \in NodesOf(m.src[e]) : InSeq(e, m.tg[n])
  /\ \A c \in Comps : m.tg[c] # <<>> => \A n \in NodesOf(m.src[c]) : InSeq(c, m.tg[n])

\* No leaked subscription: nothing notifies a disposed effect, a dependency
\* that was dropped, or a computed nobody listens to.
NoLeakedSubscription ==
  \A n \in Nodes : \A i \in DOMAIN m.tg[n] :
    LET t == m.tg[n][i] IN
    /\ n \in NodesOf(m.src[t])
    /\ IsEff(t) => ~m.dead[t]
    /\ IsComp(t) => m.tg[t] # <<>>

\* At most once per generation of a flush.
OncePerGeneration == "twice" \notin m.bad

\* An effect never re-runs to see the value it saw last time.  (Holds only
\* while no computed is read inside a batch: see README.)
NoSpuriousRun == "spurious" \notin m.bad

\* A disposed effect never runs again, even if it was already queued.
DeadNeverRuns == "deadrun" \notin m.bad

\* Laziness: with no live effect, a write evaluates nothing.
Lazy == (act[1] = "Set" /\ \A e \in Effects : m.dead[e]) => m.evald = <<>>

(* Mut names the one rule to break:                                            *)
(*   noOutdated    a notified computed is not marked outdated                  *)
(*   trustCache    a computed nobody listens to trusts its cache               *)
(*   noRetrack     dependencies first read on a re-run are not subscribed      *)
(*   leakSub       dependencies no longer read are not unsubscribed            *)
(*   zombie        dispose only unsubscribes; the flush does not check it      *)
(*   noCutoff      a queued effect runs without checking that a source moved   *)
(*   dupQueue      noCutoff, and an effect can be queued more than once        *)
(*   noParentBump  writing a child path does not bump the object               *)
(*   noReconcile   a path written back to its pre-batch value still counts     *)
(*   eager         every write recomputes every computed at once               *)
===============================================================================
