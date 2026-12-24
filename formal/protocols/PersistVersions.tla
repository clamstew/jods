--------------------------- MODULE PersistVersions ---------------------------
(* jods/persist/local with `version`: a tab with version 1 of an app stays      *)
(* open while tabs with version 2 come and go.  Version 2 has a `migrate`.      *)
(* Mirrors save() in src/persist/local.ts.  An edit is a number, and a store    *)
(* is the set of edits in it.                                                  *)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  MaxEdits,
  MaxOpens,     \* how often a tab with version 2 may open
  BackUpOther   \* TRUE: what a tab of another version saved is backed up before it is replaced

Tabs == {"old", "new"}
Ver(t) == IF t = "old" THEN 1 ELSE 2
None == [v |-> 0, e |-> {}]
VARIABLES disk, backup, open, store, dirty, found, saved, n, opens, act
vars == <<disk, backup, open, store, dirty, found, saved, n, opens, act>>

Init ==
  /\ disk = [v |-> 1, e |-> {}]
  /\ backup = None
  /\ open = [t \in Tabs |-> t = "old"]
  /\ store = [t \in Tabs |-> {}]
  /\ dirty = [t \in Tabs |-> FALSE]          \* the debounce timer runs
  /\ found = [t \in Tabs |-> disk]           \* what was stored when the tab opened
  /\ saved = {}                              \* every edit that was ever in storage
  /\ n = 0
  /\ opens = 0
  /\ act = <<"Init">>

Open ==
  /\ ~open["new"] /\ opens < MaxOpens
  /\ opens' = opens + 1
  /\ open' = [open EXCEPT !["new"] = TRUE]
  /\ store' = [store EXCEPT !["new"] = disk.e]      \* its own version, or migrated
  /\ found' = [found EXCEPT !["new"] = disk]
  /\ UNCHANGED <<disk, backup, dirty, saved, n>>
  /\ act' = <<"Open">>

Edit(t) ==
  /\ open[t] /\ n < MaxEdits
  /\ n' = n + 1
  /\ store' = [store EXCEPT ![t] = @ \cup {n + 1}]
  /\ dirty' = [dirty EXCEPT ![t] = TRUE]
  /\ UNCHANGED <<disk, backup, open, found, saved, opens>>
  /\ act' = <<"Edit", t, n + 1>>

DoSave(t) ==
  /\ backup' = IF BackUpOther /\ disk.v # Ver(t) /\ disk # found[t] /\ backup = None THEN disk ELSE backup
  /\ disk' = [v |-> Ver(t), e |-> store[t]]
  /\ saved' = saved \cup store[t]
  /\ dirty' = [dirty EXCEPT ![t] = FALSE]

Save(t) ==
  /\ dirty[t]
  /\ DoSave(t)
  /\ UNCHANGED <<open, store, found, n, opens>>
  /\ act' = <<"Save", t>>

\* A tab that closes saves a waiting change first
Close ==
  /\ open["new"]
  /\ open' = [open EXCEPT !["new"] = FALSE]
  /\ store' = [store EXCEPT !["new"] = {}]
  /\ IF dirty["new"] THEN DoSave("new") ELSE UNCHANGED <<disk, backup, saved, dirty>>
  /\ UNCHANGED <<found, n, opens>>
  /\ act' = <<"Close">>

Next == Open \/ Close \/ \E t \in Tabs : Edit(t) \/ Save(t)
Spec == Init /\ [][Next]_vars
------------------------------------------------------------------------------
Gone == saved \ (disk.e \cup backup.e \cup store["old"] \cup store["new"])

\* A saved edit is only gone when there already was a backup.
BackedUp == Gone # {} => backup # None

\* No saved edit is ever gone.  Not true: only the first backup is kept.
NothingGone == Gone = {}
==============================================================================
