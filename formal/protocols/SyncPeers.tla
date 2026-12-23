------------------------------ MODULE SyncPeers ------------------------------
(* jods/sync between N peers, at the grain where its bugs live: one step per  *)
(* JS task (a store write, a timer callback, a socket message, a socket       *)
(* open/close).  Mirrors src/sync/core.ts:                                     *)
(*   store  = the peer's store, flattened to paths ("ua" and "ub" are the two  *)
(*            children of one nested object u; "x" and "y" are top-level)      *)
(*   last   = lastSnapshot                                                     *)
(*   queued = the throttle timer is pending (`queued`)                         *)
(*   pend / btimer = batchedChanges / batchTimeout                             *)
(*   chan[<<p, q>>] = messages p sent that q has not handled yet               *)
(* A diff is a function from the changed paths to their new values; patch()    *)
(* only reads __new/__added, so that is all a message carries here.            *)
(* `act` records the last action so that traces can be replayed against the    *)
(* real build (checkers/replay-sync.mjs); it is not read by any action.        *)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
  Peers,          \* e.g. {"A", "B"}
  Paths,          \* subset of {"x", "y", "ua", "ub"}
  WritersOf,      \* "disjoint": each path has one writer; "single": only one peer writes; "any"
  MaxWrites,      \* bound on local writes
  MaxFaults,      \* bound on socket close events (0 = reliable connection)
  FaultAt,        \* which sockets may close: "any", "first" (the first peer's), "others"
  ResendOnOpen,   \* FALSE = code today: reopening the socket sends nothing
  Throttled,      \* TRUE: throttle > 0 (default 100 ms); FALSE: throttle: 0
  Batching,       \* batchUpdates
  Reorder,        \* TRUE: the transport may deliver out of order
  SnapshotReset,  \* TRUE = code today: lastSnapshot := snapshot(store) after a remote patch
  ShallowMerge,   \* TRUE = code today: Object.assign(batchedChanges, changes)
  SendLatest,     \* FALSE = code today: a batch keeps the diffs it collected; TRUE: it diffs when it sends
  EchoGuard,      \* TRUE = code today: a remote patch updates lastSnapshot at all
  Blocked,        \* paths the first peer must neither send nor accept (allowKeys / sensitiveKeys)
  FilterOut,      \* TRUE = code: outgoing diffs are filtered
  FilterIn        \* TRUE = code: incoming diffs are filtered

VARIABLES store, last, queued, pend, btimer, open, chan, nw, nf, origin, lastWrite, act

vars == <<store, last, queued, pend, btimer, open, chan, nw, nf, origin, lastWrite, act>>

Top(p) == IF p \in {"ua", "ub"} THEN "u" ELSE p
Empty == <<>>   \* the empty diff (a function with empty domain)

PeerSeq == CHOOSE s \in [1..Cardinality(Peers) -> Peers] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
PathSeq == CHOOSE s \in [1..Cardinality(Paths) -> Paths] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
Idx(s, e) == CHOOSE i \in DOMAIN s : s[i] = e

MayWrite(p, path) ==
  CASE WritersOf = "any"      -> TRUE
    [] WritersOf = "single"   -> p = PeerSeq[1]
    [] WritersOf = "disjoint" -> p = PeerSeq[((Idx(PathSeq, path) - 1) % Cardinality(Peers)) + 1]

\* The protection rules of peer p, applied to a diff
BlockedAt(p) == IF p = PeerSeq[1] THEN Blocked ELSE {}
Strip(p, d) == [q \in DOMAIN d \ BlockedAt(p) |-> d[q]]

Diff(old, new) == [p \in {q \in Paths : old[q] # new[q]} |-> new[p]]
Apply(s, d)    == [p \in Paths |-> IF p \in DOMAIN d THEN d[p] ELSE s[p]]

\* Object.assign on the top-level keys of two nested diffs: every top-level
\* key present in the new diff replaces the whole pending entry for that key.
MergeShallow(old, new) ==
  LET keep == {p \in DOMAIN old : \A q \in DOMAIN new : Top(q) # Top(p)}
  IN  [p \in keep \cup DOMAIN new |-> IF p \in DOMAIN new THEN new[p] ELSE old[p]]
MergeDeep(old, new) ==
  [p \in DOMAIN old \cup DOMAIN new |-> IF p \in DOMAIN new THEN new[p] ELSE old[p]]
Merge(old, new) == IF ShallowMerge THEN MergeShallow(old, new) ELSE MergeDeep(old, new)

\* socket.send: one copy per other peer whose socket is open; a closed
\* receiver never sees it.
Broadcast(p, d, ch) ==
  [e \in DOMAIN ch |->
     IF e[1] = p /\ open[e[2]] THEN Append(ch[e], d) ELSE ch[e]]

Init ==
  /\ store = [p \in Peers |-> [q \in Paths |-> 0]]
  /\ last = store
  \* onUpdate() calls its callback once on subscribe, so with a throttle the
  \* timer is already pending when sync() returns.
  /\ queued = [p \in Peers |-> Throttled]
  /\ pend = [p \in Peers |-> Empty]
  /\ btimer = [p \in Peers |-> FALSE]
  /\ open = [p \in Peers |-> TRUE]
  /\ chan = [e \in {e \in Peers \X Peers : e[1] # e[2]} |-> <<>>]
  /\ nw = 0 /\ nf = 0
  /\ origin = [v \in {0} |-> "init"]
  /\ lastWrite = [q \in Paths |-> 0]
  /\ act = <<"Init">>

\* SendLatest: everything that differs from the baseline goes out now
Flush(p, st, isOpen) ==
  LET d == IF FilterOut THEN Strip(p, Diff(last[p], st)) ELSE Diff(last[p], st) IN
  IF ~isOpen THEN UNCHANGED <<last, chan>>
    ELSE /\ last' = [last EXCEPT ![p] = st]
         /\ chan' = IF d = Empty THEN chan ELSE Broadcast(p, d, chan)

\* sendDiff() for peer p against store value st
SendDiffIf(p, st, isOpen) ==
  LET d == IF FilterOut THEN Strip(p, Diff(last[p], st)) ELSE Diff(last[p], st) IN
  IF SendLatest
    THEN /\ UNCHANGED pend
         /\ IF Batching
              THEN /\ btimer' = [btimer EXCEPT ![p] = @ \/ (isOpen /\ st # last[p])]
                   /\ UNCHANGED <<last, chan>>
              ELSE Flush(p, st, isOpen) /\ UNCHANGED btimer
  ELSE IF ~isOpen \/ d = Empty
    THEN UNCHANGED <<last, pend, btimer, chan>>
    ELSE /\ last' = [last EXCEPT ![p] = st]
         /\ IF Batching
              THEN /\ pend' = [pend EXCEPT ![p] = Merge(@, d)]
                   /\ btimer' = [btimer EXCEPT ![p] = TRUE]
                   /\ UNCHANGED chan
              ELSE /\ chan' = Broadcast(p, d, chan)
                   /\ UNCHANGED <<pend, btimer>>

SendDiff(p, st) == SendDiffIf(p, st, open[p])

\* A local write, then the store subscriber `schedule`
Write(p, path) ==
  /\ nw < MaxWrites
  /\ MayWrite(p, path)
  /\ LET v == nw + 1
         st == [store[p] EXCEPT ![path] = v] IN
     /\ store' = [store EXCEPT ![p] = st]
     /\ nw' = v
     /\ origin' = [x \in DOMAIN origin \cup {v} |-> IF x = v THEN p ELSE origin[x]]
     /\ lastWrite' = [lastWrite EXCEPT ![path] = v]
     /\ IF queued[p] THEN UNCHANGED <<last, pend, btimer, chan, queued>>
        ELSE IF Throttled
          THEN /\ queued' = [queued EXCEPT ![p] = TRUE]
               /\ UNCHANGED <<last, pend, btimer, chan>>
          ELSE /\ SendDiff(p, st)
               /\ UNCHANGED queued
  /\ UNCHANGED <<open, nf>>
  /\ act' = <<"Write", p, path, nw + 1>>

\* The throttle timer fires
ThrottleFire(p) ==
  /\ queued[p]
  /\ queued' = [queued EXCEPT ![p] = FALSE]
  /\ SendDiff(p, store[p])
  /\ UNCHANGED <<store, open, nw, nf, origin, lastWrite>>
  /\ act' = <<"ThrottleFire", p>>

\* The batch timer fires
BatchFire(p) ==
  /\ btimer[p]
  /\ btimer' = [btimer EXCEPT ![p] = FALSE]
  /\ pend' = [pend EXCEPT ![p] = Empty]
  /\ IF SendLatest THEN Flush(p, store[p], open[p])
     ELSE /\ chan' = IF pend[p] # Empty /\ open[p] THEN Broadcast(p, pend[p], chan) ELSE chan
          /\ UNCHANGED last
  /\ UNCHANGED <<store, queued, open, nw, nf, origin, lastWrite>>
  /\ act' = <<"BatchFire", p>>

\* handleMessage: q handles message number i from p
Deliver(p, q, i) ==
  /\ i \in DOMAIN chan[<<p, q>>]
  /\ Reorder \/ i = 1
  /\ LET d == IF FilterIn THEN Strip(q, chan[<<p, q>>][i]) ELSE chan[<<p, q>>][i]
         st == Apply(store[q], d) IN
     /\ store' = [store EXCEPT ![q] = st]
     \* a message with nothing left after filtering is dropped before the patch
     /\ last' = [last EXCEPT ![q] =
                   IF ~EchoGuard \/ d = Empty THEN @
                   ELSE IF SnapshotReset THEN st ELSE Apply(@, d)]
     /\ chan' = [chan EXCEPT ![<<p, q>>] =
                   SubSeq(@, 1, i - 1) \o SubSeq(@, i + 1, Len(@))]
  /\ UNCHANGED <<queued, pend, btimer, open, nw, nf, origin, lastWrite>>
  /\ act' = <<"Deliver", p, q, i>>

\* The socket of p closes: everything in flight to p is lost
Close(p) ==
  /\ nf < MaxFaults
  /\ CASE FaultAt = "any" -> TRUE [] FaultAt = "first" -> p = PeerSeq[1] [] FaultAt = "others" -> p # PeerSeq[1]
  /\ open[p]
  /\ open' = [open EXCEPT ![p] = FALSE]
  /\ chan' = [e \in DOMAIN chan |-> IF e[2] = p THEN <<>> ELSE chan[e]]
  /\ nf' = nf + 1
  /\ UNCHANGED <<store, last, queued, pend, btimer, nw, origin, lastWrite>>
  /\ act' = <<"Close", p>>

\* The socket reopens.  sync() only updates its status: nothing is re-sent
\* (ResendOnOpen is the obvious repair: run the subscriber once).
Open(p) ==
  /\ ~open[p]
  /\ open' = [open EXCEPT ![p] = TRUE]
  /\ IF ResendOnOpen /\ SendLatest THEN Flush(p, store[p], TRUE) /\ UNCHANGED <<queued, pend, btimer>>
     ELSE IF ~ResendOnOpen \/ queued[p] THEN UNCHANGED <<last, queued, pend, btimer, chan>>
     ELSE IF Throttled
       THEN queued' = [queued EXCEPT ![p] = TRUE] /\ UNCHANGED <<last, pend, btimer, chan>>
       ELSE SendDiffIf(p, store[p], TRUE) /\ UNCHANGED queued
  /\ UNCHANGED <<store, nw, nf, origin, lastWrite>>
  /\ act' = <<"Open", p>>

Next ==
  \/ \E p \in Peers, path \in Paths : Write(p, path)
  \/ \E p \in Peers : ThrottleFire(p) \/ BatchFire(p) \/ Close(p) \/ Open(p)
  \/ \E p, q \in Peers : p # q /\ \E i \in 1..MaxWrites : Deliver(p, q, i)

Spec == Init /\ [][Next]_vars

------------------------------------------------------------------------------
Quiescent ==
  /\ \A e \in DOMAIN chan : chan[e] = <<>>
  /\ \A p \in Peers : ~queued[p] /\ ~btimer[p] /\ open[p]

\* When nothing is pending, every peer holds the same state.
Converged == Quiescent => \A p, q \in Peers : store[p] = store[q]

\* When nothing is pending, every peer holds the last value written to every
\* path.  (Only meaningful when each path has one writer.)
NoLostWrite == Quiescent => \A p \in Peers, path \in Paths : store[p][path] = lastWrite[path]

\* A peer only ever sends values it wrote itself (no echo of remote patches).
NoEcho == \A e \in DOMAIN chan : \A i \in DOMAIN chan[e] :
            \A path \in DOMAIN chan[e][i] : origin[chan[e][i][path]] = e[1]

\* A blocked path never leaves the peer that blocks it.
NoLeak == \A e \in DOMAIN chan : \A i \in DOMAIN chan[e] : DOMAIN chan[e][i] \cap BlockedAt(e[1]) = {}

\* A blocked path only ever holds values its own peer wrote.
Guarded == \A p \in Peers : \A path \in BlockedAt(p) : origin[store[p][path]] \in {p, "init"}

\* The observable part of a state, for the JS replay
View == <<store, queued, btimer, open, chan>>
==============================================================================
