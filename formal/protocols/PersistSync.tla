----------------------------- MODULE PersistSync -----------------------------
(* One store that uses jods/persist/local and jods/sync at the same time, in    *)
(* two or more tabs.  A value then has two ways to the other tab: through       *)
(* localStorage and through the server, and one can overtake the other.         *)
(* One step per JS task, for one key.  Mirrors save() in src/persist/local.ts   *)
(* and schedule(), sendDiff() and handleMessage() in src/sync/core.ts.          *)
(*                                                                             *)
(*   net[p]   = messages on their way to p, in the order they were sent         *)
(*   saveT[p] = the debounce timer of persist runs                              *)
(*   sendT[p] = the throttle timer of sync runs                                 *)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
  Peers,       \* everyone who syncs
  Tabs,        \* the peers that save, all in one localStorage.  Others are other devices.
  Writers,     \* the peers that write
  MaxWrites,
  Takes,       \* TRUE: jods/persist/local. FALSE: jods/persist, which never takes and saves its whole state
  MaxSends,    \* bounds the replay. 99: no limit, and nothing is counted
  SendTaken,   \* TRUE: sync also sends what persist took from another tab
  TakeFromTabs \* TRUE: persist/local applies storage events. FALSE: skip takes while sync() is active (#430)

Unseen == 99
VARIABLES store, disk, base, seen, told, saveT, known, sendT, net, nw, ns, act
vars == <<store, disk, base, seen, told, saveT, known, sendT, net, nw, ns, act>>

Init ==
  /\ store = [p \in Peers |-> 0]
  /\ disk = Unseen                          \* nothing stored
  /\ base = store                           \* the value persist has saved or taken
  /\ seen = [p \in Peers |-> Unseen]        \* what persist last found or put in storage
  /\ told = [p \in Peers |-> FALSE]         \* a "storage" event is on its way
  /\ saveT = told
  /\ known = store                          \* sync's baseline: what the others have
  /\ sendT = [p \in Peers |-> TRUE]          \* sync() starts one when it is called
  /\ net = [p \in Peers |-> <<>>]
  /\ nw = 0
  /\ ns = 0
  /\ act = <<"Init">>

Write(p) ==
  /\ p \in Writers /\ nw < MaxWrites
  /\ nw' = nw + 1
  /\ store' = [store EXCEPT ![p] = nw + 1]
  /\ saveT' = [saveT EXCEPT ![p] = p \in Tabs]
  /\ sendT' = [sendT EXCEPT ![p] = TRUE]
  /\ UNCHANGED <<disk, base, seen, told, known, net, ns>>
  /\ act' = <<"Write", p, nw + 1>>

\* A value that only another tab changed goes into the store
TakeStored(p) ==
  IF TakeFromTabs /\ disk # Unseen /\ store[p] = base[p] /\ disk # seen[p]
    THEN /\ store' = [store EXCEPT ![p] = disk]
         /\ base' = [base EXCEPT ![p] = disk]
         /\ seen' = [seen EXCEPT ![p] = disk]
         /\ IF disk = store[p] THEN UNCHANGED <<known, sendT>>
            ELSE IF SendTaken THEN sendT' = [sendT EXCEPT ![p] = TRUE] /\ UNCHANGED known
            ELSE known' = [known EXCEPT ![p] = disk] /\ UNCHANGED sendT
    ELSE UNCHANGED <<store, base, seen, known, sendT>>

Take(p) ==
  /\ told[p]
  /\ told' = [told EXCEPT ![p] = FALSE]
  /\ TakeStored(p)
  /\ UNCHANGED <<disk, saveT, net, nw, ns>>
  /\ act' = <<"Take", p>>

Save(p) ==
  /\ saveT[p]
  /\ saveT' = [saveT EXCEPT ![p] = FALSE]
  /\ IF Takes /\ store[p] = base[p] THEN TakeStored(p) /\ UNCHANGED <<disk, told>>
     ELSE /\ disk' = store[p]
          /\ told' = IF disk = store[p] THEN told ELSE [q \in Peers |-> told[q] \/ (Takes /\ q \in Tabs /\ q # p)]
          /\ base' = [base EXCEPT ![p] = store[p]]
          /\ seen' = [seen EXCEPT ![p] = store[p]]
          /\ UNCHANGED <<store, known, sendT>>
  /\ UNCHANGED <<net, nw, ns>>
  /\ act' = <<"Save", p>>

Send(p) ==
  /\ sendT[p] /\ ns < MaxSends
  /\ ns' = IF MaxSends = 99 \/ store[p] = known[p] THEN ns ELSE ns + 1
  /\ sendT' = [sendT EXCEPT ![p] = FALSE]
  /\ known' = [known EXCEPT ![p] = store[p]]
  /\ net' = IF store[p] = known[p] THEN net
            ELSE [q \in Peers |-> IF q = p THEN net[q] ELSE Append(net[q], store[p])]
  /\ UNCHANGED <<store, disk, base, seen, told, saveT, nw>>
  /\ act' = <<"Send", p>>

\* sync applies a remote value.  For persist that is a write like any other.
Deliver(p) ==
  /\ net[p] # <<>>
  /\ LET v == Head(net[p]) IN
     /\ store' = [store EXCEPT ![p] = v]
     /\ known' = [known EXCEPT ![p] = v]
     /\ saveT' = [saveT EXCEPT ![p] = @ \/ (p \in Tabs /\ v # store[p])]
  /\ net' = [net EXCEPT ![p] = Tail(@)]
  /\ UNCHANGED <<disk, base, seen, told, sendT, nw, ns>>
  /\ act' = <<"Deliver", p>>

Step(p) == Take(p) \/ Save(p) \/ Send(p) \/ Deliver(p)
Next == \E p \in Peers : Write(p) \/ Step(p)
\* Timers fire and messages arrive in the end
Spec == Init /\ [][Next]_vars /\ \A p \in Peers : WF_vars(Take(p)) /\ WF_vars(Save(p)) /\ WF_vars(Send(p)) /\ WF_vars(Deliver(p))
------------------------------------------------------------------------------
Quiet == \A p \in Peers : ~told[p] /\ ~saveT[p] /\ ~sendT[p] /\ net[p] = <<>>

\* For one writer: when nothing is on its way, everyone has the last write, and it is stored.
LastWrite == Quiet => (\A p \in Peers : store[p] = nw) /\ (Tabs # {} /\ nw > 0 => disk = nw)

\* The network stays small: no value is sent around again and again
Bounded == \A p \in Peers : Len(net[p]) <= MaxWrites + 1

\* When nobody writes any more, everything comes to rest.
Settles == <>[]Quiet
==============================================================================
