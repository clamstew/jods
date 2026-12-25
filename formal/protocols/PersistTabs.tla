----------------------------- MODULE PersistTabs -----------------------------
(* jods/persist for one or two tabs sharing one storage key, one step per JS  *)
(* task: persist() is called, the async read resolves, a store write, the      *)
(* debounce timer fires, an async setItem lands, stop() is called, the user    *)
(* clears the key, the tab goes away.  Mirrors src/persist/core.ts,            *)
(* utils.ts (createDebouncedSave, setupSubscriptions) and storage.ts.          *)
(* With PerKeyMerge it is jods/persist/local instead: src/persist/local.ts.    *)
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
  OldData,       \* TRUE: the key already holds a snapshot (every key = OldValue)
  OldValue,      \* 9, or 0: then the snapshot is equal to the start values
  Async,         \* TRUE: getItem/setItem return promises
  InOrder,       \* TRUE: async setItem calls land in call order
  MaxWrites,
  CanUnload,     \* TRUE: a tab may go away with its timer pending
  CanClear,      \* TRUE: the user may clear the key once every tab has stopped
  WritersOf,     \* "any" | "disjoint" (each key written by one tab) | "single"
  CancelOnStop,  \* FALSE: stop() leaves the debounce timer armed
  LoadMerges,    \* FALSE: loaded data overwrites writes made while loading
  SkipUnchanged, \* FALSE: a tab saves on start even if nothing was stored or changed
  FlushOnStop,   \* FALSE: stop() does not save what is waiting
  OneAtATime,    \* FALSE: a tab starts a save while its last one is in flight
  SaveOnSubscribe, \* TRUE: subscribing schedules a save at once
  SameDebounce,   \* TRUE: every tab uses the same debounceMs, so timers fire in the order they were (re)armed
  \* jods/persist/local.  The rest of these say nothing when PerKeyMerge is FALSE.
  PerKeyMerge,    \* TRUE: a tab takes the keys that only another tab changed, and saves the others
  KeepUnsaved,    \* FALSE: a stored value also replaces a key this tab has changed and not saved
  AbsorbAnswers,  \* FALSE: what a subscriber writes while values are taken counts as this tab's change
  Locked,         \* FALSE: another tab can run between the read and the write of a save
  NotesEqual,     \* FALSE: a tab does not note that a key is stored when it has the same value
  Stamp,          \* keys that a subscriber in each tab sets to the tab's own value on every change
  Deletes         \* keys that a tab can also delete

None == <<>>   \* "nothing stored" (the empty function)
Unseen == 99   \* no stored value has been seen
Gone == 98     \* the key is deleted
VARIABLES disk, store, phase, rd, timer, pending, flight, nw, local, lastW, cleared, fresh, wait, act
\* Only used by jods/persist/local:
VARIABLES
  base,     \* base[t][k]: the value of k that t has saved or taken; another value in the store is unsaved
  seen,     \* seen[t][k]: what t found or put in storage when it last looked
  told,     \* told[t]: a "storage" event is on its way to t
  unsaved,  \* unsaved[t]: the keys t wrote since its last save (only for the properties)
  lastS     \* lastS[k]: the value of k in the last save by a tab that had written k (same)
mergeVars == <<base, seen, told, unsaved, lastS>>
vars == <<disk, store, phase, rd, timer, pending, flight, nw, local, lastW, cleared, fresh, wait, act, mergeVars>>

TabSeq == CHOOSE s \in [1..Cardinality(Tabs) -> Tabs] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
KeySeq == CHOOSE s \in [1..Cardinality(Keys) -> Keys] : \A i, j \in DOMAIN s : i # j => s[i] # s[j]
Idx(s, e) == CHOOSE i \in DOMAIN s : s[i] = e
MayWrite(t, k) ==
  CASE WritersOf = "any"      -> TRUE
    [] WritersOf = "single"   -> t = TabSeq[1]
    [] WritersOf = "disjoint" -> t = TabSeq[((Idx(KeySeq, k) - 1) % Cardinality(Tabs)) + 1]

Init ==
  /\ disk = IF OldData THEN [k \in Keys |-> OldValue] ELSE None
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
  /\ base = store
  /\ seen = [t \in Tabs |-> [k \in Keys |-> Unseen]]
  /\ told = [t \in Tabs |-> FALSE]
  /\ unsaved = [t \in Tabs |-> {}]
  /\ lastS = lastW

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

PersistNext ==
  \/ \E t \in Tabs : Start(t) \/ LoadDone(t) \/ TimerFire(t) \/ Stop(t) \/ Unload(t)
  \/ \E t \in Tabs, k \in Keys : Write(t, k)
  \/ \E i \in 1..(MaxWrites + Cardinality(Tabs)) : Land(i)
  \/ Clear

------------------------------------------------------------------------------
\* jods/persist/local.  Storage is always sync, and a save reads it first.
\* save() in local.ts is Sync here.

\* The subscriber that stamps every change.  It was there before persist().
Answer(t, st) == [k \in Keys |-> IF k \in Stamp THEN 10 + Idx(TabSeq, t) ELSE st[k]]

\* Each other tab that listens gets an event, unless the text stayed the same
Tell(t, v) == IF v = disk THEN told ELSE [u \in Tabs |-> told[u] \/ (u # t /\ phase[u] = "on")]

\* A tab in the middle of a save does nothing else
Free(t) == \A i \in DOMAIN flight : flight[i].t # t

\* Take what only other tabs changed.  With `saves`, then save what this tab
\* changed.  An event and the first call only take.
Sync(t, saves) ==
  LET changed == {k \in Keys : store[t][k] # base[t][k]}
      kept    == IF KeepUnsaved THEN changed ELSE {}
      \* A key that t never saw stored is not deleted: an older app may not know it
      absent  == {k \in Keys : disk # None /\ disk[k] = Gone /\ seen[t][k] = Unseen}
      new     == IF disk = None THEN {} ELSE {k \in Keys \ (kept \cup absent) : disk[k] # seen[t][k]}
      taken   == [k \in Keys |-> IF k \in new THEN disk[k] ELSE store[t][k]]
      st      == IF taken = store[t] THEN taken ELSE Answer(t, taken)
      answers == ~AbsorbAnswers /\ st # taken IN
  /\ store' = [store EXCEPT ![t] = st]
  /\ IF saves /\ changed # {}
       THEN /\ base' = [base EXCEPT ![t] = st]
            /\ seen' = [seen EXCEPT ![t] = st]
            /\ unsaved' = [unsaved EXCEPT ![t] = {}]
            /\ lastS' = [k \in Keys |-> IF k \in unsaved[t] THEN local[t][k] ELSE lastS[k]]
            /\ timer' = Disarm(t)
            /\ IF Locked THEN disk' = st /\ told' = Tell(t, st) /\ UNCHANGED flight
                         ELSE flight' = Append(flight, [t |-> t, v |-> st]) /\ UNCHANGED <<disk, told>>
       ELSE /\ base' = [base EXCEPT ![t] = [k \in Keys |->
                 IF k \in kept THEN base[t][k] ELSE IF answers THEN taken[k] ELSE st[k]]]
            /\ seen' = [seen EXCEPT ![t] = [k \in Keys |->
                 IF disk = None \/ (~NotesEqual /\ taken[k] = store[t][k] /\ seen[t][k] = Unseen) THEN Unseen
                 ELSE IF k \in new THEN disk[k] ELSE seen[t][k]]]
            /\ told' = [told EXCEPT ![t] = saves /\ told[t]]
            /\ timer' = IF saves THEN Disarm(t) ELSE IF answers THEN Arm(t) ELSE timer
            /\ UNCHANGED <<disk, flight, unsaved, lastS>>

LocalStart(t) ==
  /\ phase[t] = "new"
  /\ phase' = [phase EXCEPT ![t] = "on"]
  /\ Sync(t, FALSE)
  /\ UNCHANGED <<nw, local, lastW>>
  /\ act' = <<"Start", t>>

\* The browser sends "storage"
Take(t) ==
  /\ told[t] /\ phase[t] = "on" /\ Free(t)
  /\ Sync(t, FALSE)
  /\ UNCHANGED <<phase, nw, local, lastW>>
  /\ act' = <<"Take", t>>

LocalWrite(t, k, v) ==
  /\ nw < MaxWrites
  /\ phase[t] # "gone" /\ Free(t)
  /\ MayWrite(t, k) /\ k \notin Stamp
  \* A tab that opens after the delete never saw k stored, and keeps its start value
  /\ v = Gone => k \in Deletes /\ store[t][k] # Gone /\ \A u \in Tabs : phase[u] # "new"
  /\ store' = [store EXCEPT ![t] = Answer(t, [@ EXCEPT ![k] = v])]
  /\ IF phase[t] = "new" THEN base' = [base EXCEPT ![t] = store'[t]] ELSE UNCHANGED base
  /\ IF phase[t] = "on"
       THEN /\ local' = [local EXCEPT ![t][k] = v]
            /\ lastW' = [lastW EXCEPT ![k] = v]
            /\ unsaved' = [unsaved EXCEPT ![t] = @ \cup {k}]
            /\ timer' = Arm(t)
       ELSE UNCHANGED <<local, lastW, unsaved, timer>>
  /\ nw' = nw + 1
  /\ UNCHANGED <<disk, phase, flight, seen, told, lastS>>
  /\ act' = <<"Write", t, k, v>>

LocalTimerFire(t) ==
  /\ timer[t] # 0 /\ Free(t)
  /\ SameDebounce => Earliest(t)
  /\ Sync(t, TRUE)
  /\ UNCHANGED <<phase, nw, local, lastW>>
  /\ act' = <<"TimerFire", t>>

LocalStop(t) ==
  /\ phase[t] = "on" /\ Free(t)
  /\ phase' = [phase EXCEPT ![t] = "stopped"]
  /\ IF timer[t] # 0 THEN Sync(t, TRUE)
     ELSE UNCHANGED <<disk, store, timer, flight, base, seen, told, unsaved, lastS>>
  /\ UNCHANGED <<nw, local, lastW>>
  /\ act' = <<"Stop", t>>

\* The second half of a save, when saves are not Locked
LocalLand(i) ==
  /\ i \in DOMAIN flight
  /\ disk' = flight[i].v
  /\ told' = Tell(flight[i].t, flight[i].v)
  /\ flight' = SubSeq(flight, 1, i - 1) \o SubSeq(flight, i + 1, Len(flight))
  /\ UNCHANGED <<store, phase, timer, nw, local, lastW, base, seen, unsaved, lastS>>
  /\ act' = <<"Land", i>>

LocalNext ==
  \/ \E t \in Tabs : LocalStart(t) \/ Take(t) \/ LocalTimerFire(t) \/ LocalStop(t)
  \/ \E t \in Tabs, k \in Keys, v \in {nw + 1, Gone} : LocalWrite(t, k, v)
  \/ \E i \in 1..Cardinality(Tabs) : LocalLand(i)

Next == IF PerKeyMerge THEN LocalNext /\ UNCHANGED <<rd, pending, cleared, fresh, wait>>
                       ELSE PersistNext /\ UNCHANGED mergeVars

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

\* The rest is about jods/persist/local.
\* When nothing is pending, every tab shows what is stored.
Agree == Quiet /\ (\A t \in Tabs : ~told[t]) => \A t \in Tabs : disk = None \/ store[t] = disk

\* When nothing is pending, storage holds each key as the last tab that had
\* written it saved it.
LastSaveWins == Quiet => \A k \in Keys : lastS[k] # 0 => disk[k] = lastS[k]

\* A tab only waits to save something that was written in it, never an answer
\* to another tab.  So there are never more saves than writes.
NoAnswers == \A t \in Tabs : timer[t] # 0 => unsaved[t] # {}
==============================================================================
