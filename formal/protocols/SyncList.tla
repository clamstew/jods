------------------------------- MODULE SyncList -------------------------------
(* jods/sync on an array, between two peers, with throttle: 0.                 *)
(* diff() describes an array change by index ("index 0 is now b", "index 1     *)
(* was removed", "index 2 was added") and patch() applies it by index.         *)
(* A list is a sequence of positive numbers; 0 stands for a hole (an index     *)
(* that does not exist, which JSON prints as null).  A message maps indices    *)
(* to the new value, or to 0 for "removed".                                    *)
(* Once any list has a hole the model stops: what the code does with sparse    *)
(* arrays afterwards is not modelled.                                          *)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
  Peers,      \* two peers
  InitLen,    \* both lists start as <<1, ..., InitLen>>
  MaxEdits,   \* bound on local edits
  Isolated,   \* TRUE: a peer only edits when no message is in flight
  CloseGaps,  \* FALSE = code today: a removal or a late index can leave a hole
  Shrink      \* TRUE = code today: patch() drops trailing holes after a removal

VARIABLES list, last, chan, ne, pushed, removed, act
vars == <<list, last, chan, ne, pushed, removed, act>>

MaxLen == InitLen + MaxEdits
Max(a, b) == IF a > b THEN a ELSE b
Holes(l) == \E i \in DOMAIN l : l[i] = 0
Sound == \A p \in Peers : ~Holes(list[p])

\* diff(): by index
Diff(old, new) ==
  LET idx == {i \in 1..Max(Len(old), Len(new)) :
                i > Len(old) \/ i > Len(new) \/ old[i] # new[i]}
  IN  [i \in idx |-> IF i > Len(new) THEN 0 ELSE new[i]]

\* shrinkArray(): drop trailing holes
RECURSIVE Trim(_)
Trim(l) == IF l # <<>> /\ l[Len(l)] = 0 THEN Trim(SubSeq(l, 1, Len(l) - 1)) ELSE l

\* patch(): assign or delete each index; shrink if anything was deleted
Apply(l, d) ==
  LET sets == {i \in DOMAIN d : d[i] # 0}
      top == IF sets = {} THEN Len(l) ELSE Max(Len(l), CHOOSE i \in sets : \A j \in sets : j <= i)
      raw == [i \in 1..top |-> IF i \in DOMAIN d THEN d[i] ELSE IF i <= Len(l) THEN l[i] ELSE 0]
  IN  IF Shrink /\ \E i \in DOMAIN d : d[i] = 0 THEN Trim(raw) ELSE raw

\* The repair: an index past the end goes to the end, and holes are closed
RECURSIVE Put(_, _, _)
Put(l, d, i) ==
  IF i > MaxLen THEN l
  ELSE IF i \notin DOMAIN d \/ (d[i] = 0 /\ i > Len(l)) THEN Put(l, d, i + 1)
  ELSE Put(IF i > Len(l) THEN Append(l, d[i]) ELSE [l EXCEPT ![i] = d[i]], d, i + 1)
Patch(l, d) == IF CloseGaps THEN SelectSeq(Put(l, d, 1), LAMBDA v : v # 0) ELSE Apply(l, d)

Other(p) == CHOOSE q \in Peers : q # p

Init ==
  /\ list = [p \in Peers |-> [i \in 1..InitLen |-> i]]
  /\ last = list
  /\ chan = [p \in Peers |-> <<>>]      \* chan[p]: messages sent by p
  /\ ne = 0
  /\ pushed = {} /\ removed = {}
  /\ act = <<"Init">>

Edit(p, l) ==
  /\ Sound
  /\ ne < MaxEdits
  /\ Isolated => \A q \in Peers : chan[q] = <<>>
  /\ list' = [list EXCEPT ![p] = l]
  /\ last' = [last EXCEPT ![p] = l]
  /\ chan' = [chan EXCEPT ![p] = Append(@, Diff(last[p], l))]
  /\ ne' = ne + 1

Push(p) ==
  /\ Edit(p, Append(list[p], InitLen + ne + 1))
  /\ pushed' = pushed \cup {InitLen + ne + 1}
  /\ UNCHANGED removed
  /\ act' = <<"Push", p, InitLen + ne + 1>>

RemoveAt(p, i) ==
  /\ i \in DOMAIN list[p]
  /\ Edit(p, SubSeq(list[p], 1, i - 1) \o SubSeq(list[p], i + 1, Len(list[p])))
  /\ removed' = removed \cup {list[p][i]}
  /\ UNCHANGED pushed
  /\ act' = <<"RemoveAt", p, i>>

Deliver(p) ==
  /\ Sound
  /\ chan[p] # <<>>
  /\ LET q == Other(p)
         l == Patch(list[q], Head(chan[p])) IN
     /\ list' = [list EXCEPT ![q] = l]
     /\ last' = [last EXCEPT ![q] = l]
  /\ chan' = [chan EXCEPT ![p] = Tail(@)]
  /\ UNCHANGED <<ne, pushed, removed>>
  /\ act' = <<"Deliver", p>>

Next ==
  \/ \E p \in Peers : Push(p) \/ Deliver(p)
  \/ \E p \in Peers, i \in 1..(InitLen + MaxEdits) : RemoveAt(p, i)

Spec == Init /\ [][Next]_vars
-------------------------------------------------------------------------------
Quiescent == \A p \in Peers : chan[p] = <<>>

\* A synced list never gets a hole.
NoHoles == Sound

\* When nothing is in flight, both peers hold the same list.
Converged == Quiescent => \A p, q \in Peers : list[p] = list[q]

\* When nothing is in flight, every item that was pushed and never removed
\* is in every list.
NoLostItem ==
  Quiescent => \A v \in pushed \ removed : \A p \in Peers : \E i \in DOMAIN list[p] : list[p][i] = v
===============================================================================
