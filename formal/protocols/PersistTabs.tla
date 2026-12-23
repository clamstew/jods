----------------------------- MODULE PersistTabs -----------------------------
(* jods/persist for one or two tabs sharing one storage key, one step per JS  *)
(* task: persist() is called, the async read resolves, a store write, the      *)
(* debounce timer fires, an async setItem lands, stop() is called, the user    *)
(* clears the key, the tab goes away.  Mirrors src/persist/core.ts,            *)
(* utils.ts (createDebouncedSave, setupSubscriptions) and storage.ts.          *)
(*                                                                             *)
(*   disk      = the stored snapshot, or None                                  *)
(*   store[t]  = tab t's store                                                 *)
(*   phase[t]  = "new" | "loading" | "on" | "stopped" | "gone"                 *)
(*   rd[t]     = what the async getItem will resolve with                      *)
(*   timer[t]  = the debounce timer is pending; pending[t] = pendingState      *)
(*   flight    = async setItem calls that have not landed, in call order       *)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
  Tabs,          \* e.g. {"T1"} or {"T1", "T2"}
  Keys,          \* e.g. {"a", "b"}
  OldData,       \* TRUE: the key already holds a snapshot (every key = 9)
  Async,         \* TRUE: getItem/setItem return promises
  InOrder,       \* TRUE: async setItem calls land in call order
  MaxWrites,
  CanUnload,     \* TRUE: a tab may go away with its timer pending
  CanClear,      \* TRUE: the user may clear the key once every tab has stopped
  WritersOf,     \* "any" | "disjoint" (each key written by one tab) | "single"
  CancelOnStop,  \* FALSE = code today: stop() leaves the debounce timer armed
  LoadMerges,    \* FALSE = code today: loaded data overwrites writes made while loading
  SkipUnchanged, \* FALSE = code today: a tab saves on start even if nothing was stored or changed
  FlushOnStop,   \* FALSE = code today: stop() does not save what is waiting
  OneAtATime,    \* FALSE = code today: a tab starts a save while its last one is in flight
  SaveOnSubscribe, \* TRUE = code today: subscribing schedules a save at once
  SameDebounce    \* TRUE: every tab uses the same debounceMs, so timers fire in the order they were (re)armed

None == <<>>   \* "nothing stored" (the empty function)
VARIABLES disk, store, phase, rd, timer, pending, flight, nw, local, lastW, cleared, fresh, wait, act
vars == <<disk, store, phase, rd, timer, pending, flight, nw, local, lastW, cleared, fresh, wait, act>>

TabSeq == CHOOSE s \in [1..Cardinality(Tabs) -> Tabs] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
KeySeq == CHOOSE s \in [1..Cardinality(Keys) -> Keys] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
Idx(s, e) == CHOOSE i \in DOMAIN s : s[i] = e
MayWrite(t, k) ==
  CASE WritersOf = "any"      -> TRUE
    [] WritersOf = "single"   -> t = TabSeq[1]
    [] WritersOf = "disjoint" -> t = TabSeq[((Idx(KeySeq, k) - 1) % Cardinality(Tabs)) + 1]

Init ==
  /\ disk = IF OldData THEN [k \in Keys |-> 9] ELSE None
  /\ store = [t \in Tabs |-> [k \in Keys |-> 0]]
  /\ phase = [t \in Tabs |-> "new"]
  /\ rd = [t \in Tabs |-> None]
  /\ timer = [t \in Tabs |-> 0]                   \* 0 = not armed, else its rank among armed timers
  /\ pending = [t \in Tabs |-> None]
  /\ flight = <<>>
  /\ nw = 0
  /\ local = [t \in Tabs |-> [k \in Keys |-> 0]]   \* last value t wrote to k after calling persist() (0 = never)
  /\ lastW = [k \in Keys |-> 0]                   \* last value any tab wrote to k after calling persist()
  /\ cleared = FALSE
  /\ fresh = [t \in Tabs |-> None]                \* what t loaded, until its first save
  /\ wait = [t \in Tabs |-> None]                 \* the save t will start when its last one lands
  /\ act = <<"Init">>

\* Timers are kept as ranks (1 = armed longest ago), so only their order
\* is part of the state.
Rank(t, u) == IF timer[u] = 0 THEN 0
              ELSE Cardinality({w \in Tabs \ {t} : timer[w] # 0 /\ timer[w] <= timer[u]})
Arm(t)    == [u \in Tabs |-> IF u = t THEN Cardinality({w \in Tabs \ {t} : timer[w] # 0}) + 1 ELSE Rank(t, u)]
Disarm(t) == [u \in Tabs |-> IF u = t THEN 0 ELSE Rank(t, u)]
Earliest(t) == \A u \in Tabs : timer[u] # 0 => timer[t] <= timer[u]

\* applyLoadedData: every stored key is assigned to the store
Hydrate(t, data) ==
  IF data = None THEN store[t]
  ELSE [k \in Keys |-> IF LoadMerges /\ local[t][k] # 0 THEN store[t][k] ELSE data[k]]

\* setupSubscriptions: onUpdate calls back once on subscribe, which schedules a save
Subscribe(t, st, data) ==
  /\ fresh' = [fresh EXCEPT ![t] = data]
  /\ phase' = [phase EXCEPT ![t] = "on"]
  /\ IF SaveOnSubscribe /\ ~(SkipUnchanged /\ data = None /\ \A k \in Keys : local[t][k] = 0)
       THEN timer' = Arm(t) /\ pending' = [pending EXCEPT ![t] = st]
       ELSE UNCHANGED <<timer, pending>>

Start(t) ==
  /\ phase[t] = "new"
  /\ IF Async
       THEN /\ phase' = [phase EXCEPT ![t] = "loading"]
            /\ rd' = [rd EXCEPT ![t] = disk]
            /\ UNCHANGED <<store, timer, pending, fresh>>
       ELSE /\ store' = [store EXCEPT ![t] = Hydrate(t, disk)]
            /\ Subscribe(t, Hydrate(t, disk), disk)
            /\ UNCHANGED rd
  /\ UNCHANGED <<disk, flight, nw, local, lastW, cleared, wait>>
  /\ act' = <<"Start", t>>

LoadDone(t) ==
  /\ phase[t] = "loading"
  /\ store' = [store EXCEPT ![t] = Hydrate(t, rd[t])]
  /\ Subscribe(t, Hydrate(t, rd[t]), rd[t])
  /\ UNCHANGED <<disk, rd, flight, nw, local, lastW, cleared, wait>>
  /\ act' = <<"LoadDone", t>>

Write(t, k) ==
  /\ nw < MaxWrites
  /\ phase[t] \in {"new", "loading", "on", "stopped"}
  /\ MayWrite(t, k)
  /\ LET st == [store[t] EXCEPT ![k] = nw + 1] IN
     /\ store' = [store EXCEPT ![t] = st]
     /\ IF phase[t] = "new" THEN UNCHANGED <<local, lastW>>
        ELSE local' = [local EXCEPT ![t][k] = nw + 1] /\ lastW' = [lastW EXCEPT ![k] = nw + 1]
     /\ IF phase[t] = "on"
          THEN timer' = Arm(t) /\ pending' = [pending EXCEPT ![t] = st]
          ELSE UNCHANGED <<timer, pending>>
  /\ nw' = nw + 1
  /\ UNCHANGED <<disk, phase, rd, flight, cleared, fresh, wait>>
  /\ act' = <<"Write", t, k, nw + 1>>

\* setItem(pending[t]), or nothing when it is what t loaded
Save(t) ==
  LET op == [t |-> t, v |-> pending[t]]
      busy == \E i \in DOMAIN flight : flight[i].t = t IN
  /\ fresh' = [fresh EXCEPT ![t] = None]
  /\ IF SkipUnchanged /\ fresh[t] # None /\ pending[t] = fresh[t] THEN UNCHANGED <<disk, flight, wait>>
     ELSE IF ~Async THEN disk' = pending[t] /\ UNCHANGED <<flight, wait>>
     ELSE IF OneAtATime /\ busy THEN wait' = [wait EXCEPT ![t] = pending[t]] /\ UNCHANGED <<disk, flight>>
     ELSE flight' = Append(flight, op) /\ UNCHANGED <<disk, wait>>

TimerFire(t) ==
  /\ timer[t] # 0
  /\ SameDebounce => Earliest(t)
  /\ timer' = Disarm(t)
  /\ pending' = [pending EXCEPT ![t] = None]
  /\ Save(t)
  /\ UNCHANGED <<store, phase, rd, nw, local, lastW, cleared>>
  /\ act' = <<"TimerFire", t>>

Land(i) ==
  /\ i \in DOMAIN flight
  /\ InOrder => i = 1
  /\ disk' = flight[i].v
  /\ LET t == flight[i].t
         rest == SubSeq(flight, 1, i - 1) \o SubSeq(flight, i + 1, Len(flight)) IN
     /\ flight' = IF wait[t] = None THEN rest ELSE Append(rest, [t |-> t, v |-> wait[t]])
     /\ wait' = [wait EXCEPT ![t] = None]
  /\ UNCHANGED <<store, phase, rd, timer, pending, nw, local, lastW, cleared, fresh>>
  /\ act' = <<"Land", i>>

Stop(t) ==
  /\ phase[t] = "on"
  /\ phase' = [phase EXCEPT ![t] = "stopped"]
  /\ IF CancelOnStop \/ FlushOnStop
       THEN timer' = Disarm(t) /\ pending' = [pending EXCEPT ![t] = None]
       ELSE UNCHANGED <<timer, pending>>
  /\ IF FlushOnStop /\ timer[t] # 0 THEN Save(t) ELSE UNCHANGED <<disk, flight, fresh, wait>>
  /\ UNCHANGED <<store, rd, nw, local, lastW, cleared>>
  /\ act' = <<"Stop", t>>

\* clearPersisted(), once persistence has been stopped everywhere and
\* nothing is in flight
Clear ==
  /\ CanClear /\ ~cleared
  /\ \A t \in Tabs : phase[t] = "stopped"
  /\ flight = <<>>
  /\ disk' = None
  /\ cleared' = TRUE
  /\ UNCHANGED <<store, phase, rd, timer, pending, flight, nw, local, lastW, fresh, wait>>
  /\ act' = <<"Clear">>

\* The tab is closed or reloaded: pending timers never run
Unload(t) ==
  /\ CanUnload
  /\ phase[t] = "on"
  /\ phase' = [phase EXCEPT ![t] = "gone"]
  /\ timer' = Disarm(t)
  /\ UNCHANGED <<disk, store, rd, pending, flight, nw, local, lastW, cleared, fresh, wait>>
  /\ act' = <<"Unload", t>>

Next ==
  \/ \E t \in Tabs : Start(t) \/ LoadDone(t) \/ TimerFire(t) \/ Stop(t) \/ Unload(t)
  \/ \E t \in Tabs, k \in Keys : Write(t, k)
  \/ \E i \in 1..(MaxWrites + Cardinality(Tabs)) : Land(i)
  \/ Clear

Spec == Init /\ [][Next]_vars
------------------------------------------------------------------------------
Quiet == flight = <<>> /\ \A t \in Tabs : timer[t] = 0 /\ phase[t] \in {"on", "gone"}

\* Once a tab has written a key after calling persist(), nothing but its own later writes changes
\* that key in its store (hydration must not roll a local write back).
NoClobber == \A t \in Tabs, k \in Keys : local[t][k] # 0 => store[t][k] = local[t][k]

\* When nothing is pending, storage holds exactly what the (single) tab holds.
Durable == Quiet => \A t \in Tabs : disk = store[t]

\* When nothing is pending, storage holds the last value written to every
\* key, whichever tab wrote it.
NoLostKey == Quiet => \A k \in Keys : lastW[k] # 0 => (disk # None /\ disk[k] = lastW[k])

\* After stop() everywhere and clearPersisted(), the key stays empty.
ClearSticks == cleared => disk = None
==============================================================================
