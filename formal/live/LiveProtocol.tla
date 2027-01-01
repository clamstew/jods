---------------------------- MODULE LiveProtocol ----------------------------
(*
 * Abstract TLA+ model of jods/live at 3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f.
 * See README.md for the mapping to src/live, the bounds and the limitations.
 *
 * Modes:
 *   "v700"          - behavior at the commit above. Tabs do not send decisions
 *                     about refused writes to other tabs.
 *   "fixed-attempt" - tabs send the set of refused writes, and peers remove
 *                     those writes from their values and waiting sets.
 *                     This attempt still violates the invariants.
 *
 * When the fixes for #740, #741 and #742 land, add a mode here that models the
 * actual fix, add a matching .cfg file, and register it in CHECKS in run.mjs.
 *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  MODE,         \* "v700" or "fixed-attempt"
  MAX_TS,       \* max op timestamp (e.g. 2)
  MAX_RESTARTS, \* max server restarts (e.g. 1)
  VALUE_REFUSALS \* TRUE: k1 writes with a value above 1 are also refused

TABS == {"A", "B"}
KEYS == {"k1", "secret"}
NONE == [ts |-> 0, who |-> "none", val |-> 0]

Max(a, b) == IF a >= b THEN a ELSE b
WhoRank(w) == IF w = "B" THEN 2 ELSE IF w = "A" THEN 1 ELSE 0
Later(o1, o2) == o1.ts > o2.ts \/ (o1.ts = o2.ts /\ WhoRank(o1.who) > WhoRank(o2.who))
\* canWrite receives the path and the value (src/live/serve.ts:93-105).
Allowed(k, op) ==
  /\ k # "secret"
  /\ ~(VALUE_REFUSALS /\ k = "k1" /\ op.val > 1)
ASSUME VALUE_REFUSALS \in BOOLEAN

VARIABLES
  \* Server state
  sStart,       \* server start epoch (1..1+MAX_RESTARTS)
  sAt,          \* server sequence number
  sVal,         \* [KEYS -> Op]
  sFile,        \* persisted server state [KEYS -> Op]
  sFileStart,   \* persisted server start epoch
  confirmed,    \* set of accepted ops confirmed to a client (for ConfirmedNeverLost)

  \* Tab states (Tab A has persist()+sync(); Tab B has persist() only, e.g. offline/background)
  tStart,       \* [TABS -> Nat]
  tAt,          \* [TABS -> Nat]
  tHeard,       \* [TABS -> Nat]
  tFrom,        \* [TABS -> Nat]
  tVal,         \* [TABS -> [KEYS -> Op]]
  tWait,        \* [TABS -> SUBSET [key: KEYS, op: Op]]
  tDone,        \* [TABS -> [TABS -> Nat]]  (highest decided/refused ts per tab)
  tRefused,     \* [TABS -> SUBSET [key: KEYS, op: Op]]  (explicit refused ops, used in MODE="fixed-attempt")
  tNextTs,      \* [TABS -> Nat]

  \* WebSocket channels between Tab A and Server
  aConnected,   \* BOOLEAN
  aHiSent,      \* BOOLEAN
  aFlying,      \* Seq(SUBSET [key: KEYS, op: Op])
  c2s,          \* Seq(Msg)
  s2c,          \* Seq(Msg)

  \* Shared localStorage (equal.ts): each posted message has an id; tabs track seen ids
  disk,         \* Seq(DiskMsg)
  tSeen,        \* [TABS -> SUBSET Nat]
  refusedOps,   \* set of [key: KEYS, op: Op] that the server refused
  written       \* ghost history of every local write (for AllowedWriteNeverLost)

vars == <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
          tStart, tAt, tHeard, tFrom, tVal, tWait, tDone, tRefused, tNextTs,
          aConnected, aHiSent, aFlying, c2s, s2c, disk, tSeen, refusedOps, written>>

EmptyVal == [k \in KEYS |-> NONE]
EmptyDone == [t \in TABS |-> 0]

Init ==
  /\ sStart = 1
  /\ sAt = 0
  /\ sVal = EmptyVal
  /\ sFile = EmptyVal
  /\ sFileStart = 1
  /\ confirmed = {}
  /\ tStart = [t \in TABS |-> 1]
  /\ tAt = [t \in TABS |-> 0]
  /\ tHeard = [t \in TABS |-> 0]
  /\ tFrom = [t \in TABS |-> 0]
  /\ tVal = [t \in TABS |-> EmptyVal]
  /\ tWait = [t \in TABS |-> {}]
  /\ tDone = [t \in TABS |-> EmptyDone]
  /\ tRefused = [t \in TABS |-> {}]
  /\ tNextTs = [t \in TABS |-> 1]
  /\ aConnected = TRUE
  /\ aHiSent = TRUE
  /\ aFlying = <<>>
  /\ c2s = <<>>
  /\ s2c = <<>>
  /\ disk = <<>>
  /\ tSeen = [t \in TABS |-> {}]
  /\ refusedOps = {}
  /\ written = {}

ASSUME MODE \in {"v700", "fixed-attempt"}

\* Helper: build a DiskMsg from tab t
MakeDiskMsg(t, isAll, ofStart, atNum, sureSet, opsSet, doneMap) ==
  [ fromTab |-> t,
    all     |-> isAll,
    of      |-> ofStart,
    from    |-> IF isAll THEN tFrom[t] ELSE Max(atNum, tHeard[t]),
    at      |-> atNum,
    to      |-> Max(atNum, tHeard[t]),
    sure    |-> sureSet,
    ops     |-> opsSet,
    done    |-> EmptyDone,
    no      |-> IF MODE = "fixed-attempt" THEN doneMap ELSE {} ]

\* Highest refusal timestamp for one sender, or 0 if there is none.
\* The page records refusals in src/live/page.ts:56-57.
RECURSIVE HighestRefused(_, _, _)
HighestRefused(no, w, n) ==
  IF n = 0 THEN 0
  ELSE IF \E e \in no : e.op.who = w /\ e.op.ts = n THEN n
  ELSE HighestRefused(no, w, n - 1)

\* put removes the value it replaces from wait (src/live/changes.ts:364-366,
\* called from take at src/live/changes.ts:572). Drop waiting writes that a
\* later value of the same key has replaced.
DropSuperseded(waiting, before, after) ==
  {e \in waiting : ~ (after[e.key] # before[e.key] /\ Later(after[e.key], e.op))}

\* Helper: all ops currently in val map (excluding NONE)
AllOps(valMap) == { [key |-> k, op |-> valMap[k]] : k \in { kk \in KEYS : valMap[kk] # NONE } }

\* 1. A tab writes locally to key k
MaxTsIn(valMap) == Max(valMap["k1"].ts, valMap["secret"].ts)

TabWrite(t, k) ==
  /\ Max(tNextTs[t], MaxTsIn(tVal[t]) + 1) <= MAX_TS
  /\ Len(disk) < 6
  /\ LET nextT == Max(tNextTs[t], MaxTsIn(tVal[t]) + 1)
         op == [ts |-> nextT, who |-> t, val |-> nextT]
         entry == [key |-> k, op |-> op]
         newVal == [tVal[t] EXCEPT ![k] = op]
         newWait == { e \in tWait[t] : e.key # k } \cup {entry}
         dMsg == MakeDiskMsg(t, FALSE, tStart[t], tAt[t], {}, {entry}, tRefused[t])
     IN
     /\ tNextTs' = [tNextTs EXCEPT ![t] = nextT + 1]
     /\ tVal' = [tVal EXCEPT ![t] = newVal]
     /\ tWait' = [tWait EXCEPT ![t] = newWait]
     /\ disk' = Append(disk, dMsg)
     /\ tSeen' = [tSeen EXCEPT ![t] = @ \cup {Len(disk) + 1}]
     /\ IF t = "A" /\ aConnected
        THEN /\ aFlying' = Append(aFlying, {entry})
             /\ c2s' = Append(c2s, [kind |-> "ops", ops |-> {entry}])
        ELSE UNCHANGED <<aFlying, c2s>>
     /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                    tStart, tAt, tHeard, tFrom, tDone, tRefused, aConnected, aHiSent, s2c, refusedOps>>
     /\ written' = written \cup {entry}

\* 2. Server processes a client message from Tab A (serve.ts)
ServerRecv ==
  /\ Len(c2s) > 0
  /\ LET m == Head(c2s)
     IN IF m.kind = "hi"
        THEN
          LET reply == [kind |-> "hi", ok |-> TRUE, start |-> sStart, at |-> sAt,
                        ops |-> AllOps(sVal), no |-> {}]
          IN /\ c2s' = Tail(c2s)
             /\ s2c' = Append(s2c, reply)
             /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                            tStart, tAt, tHeard, tFrom, tVal, tWait, tDone, tRefused, tNextTs,
                            aConnected, aHiSent, aFlying, disk, tSeen, refusedOps, written>>
        ELSE
          LET acc == { e \in m.ops : Allowed(e.key, e.op) /\ Later(e.op, sVal[e.key]) }
              \* A repeat of the write the server already has is known, not refused
              \* (src/live/serve.ts:107-110, :126 and :142).
              rej == { e \in m.ops :
                        /\ sVal[e.key] # e.op
                        /\ (~Allowed(e.key, e.op) \/ ~Later(e.op, sVal[e.key])) }
              newVal == [k \in KEYS |->
                          IF \E e \in acc : e.key = k
                          THEN (CHOOSE e \in acc : e.key = k /\ \A e2 \in acc : e2.key = k => ~Later(e2.op, e.op)).op
                          ELSE sVal[k]]
              newAt == IF acc # {} THEN sAt + 1 ELSE sAt
              \* Server returns ops at paths of rejected ops (only if non-NONE in newVal!)
              backOps == { [key |-> e.key, op |-> newVal[e.key]] :
                           e \in { r \in rej : newVal[r.key] # NONE } }
              reply == [kind |-> "ops", ok |-> TRUE, start |-> sStart, at |-> newAt,
                        ops |-> backOps, no |-> rej]
          IN /\ sVal' = newVal
             /\ sAt' = newAt
             /\ sFile' = newVal
             /\ sFileStart' = sStart
             /\ refusedOps' = refusedOps \cup rej
             /\ c2s' = Tail(c2s)
             /\ s2c' = Append(s2c, reply)
             /\ UNCHANGED <<sStart, confirmed,
                            tStart, tAt, tHeard, tFrom, tVal, tWait, tDone, tRefused, tNextTs,
                            aConnected, aHiSent, aFlying, disk, tSeen, written>>

\* 3. Server crashes after writing file, drops connections, and restarts from sFile (file.ts + serve.ts)
ServerCrashRestart ==
  /\ sStart <= MAX_RESTARTS
  /\ sStart' = sStart + 1
  /\ sVal' = sFile
  /\ sAt' = 0
  /\ sFileStart' = sStart + 1
  /\ aConnected' = FALSE
  /\ aHiSent' = FALSE
  /\ aFlying' = <<>>
  /\ c2s' = <<>>
  /\ s2c' = <<>>
  /\ UNCHANGED <<sFile, confirmed,
                 tStart, tAt, tHeard, tFrom, tVal, tWait, tDone, tRefused, tNextTs,
                 disk, tSeen, refusedOps, written>>

\* 4. Tab A reconnects and sends hi (page.ts: dial)
TabAReconnect ==
  /\ ~aConnected
  /\ ~aHiSent
  /\ aHiSent' = TRUE
  /\ aFlying' = <<{}>>
  /\ c2s' = Append(c2s, [kind |-> "hi", hi |-> tStart["A"], at |-> tAt["A"]])
  /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                 tStart, tAt, tHeard, tFrom, tVal, tWait, tDone, tRefused, tNextTs,
                 aConnected, s2c, disk, tSeen, refusedOps, written>>

\* 5. Tab A receives server reply (page.ts + changes.ts: take + equal.ts: side)
TabARecvServer ==
  /\ Len(s2c) > 0
  /\ Len(disk) < 6
  /\ LET m == Head(s2c)
         sent == IF m.ok /\ Len(aFlying) > 0 THEN Head(aFlying) ELSE {}
         restFlying == IF m.ok /\ Len(aFlying) > 0 THEN Tail(aFlying) ELSE aFlying
         no == m.no
         okSent == sent \ no
         isNewStart == m.start # tStart["A"]
         \* Update r.done for refused ops (page.ts lines 56-57)
         newDone == [w \in TABS |->
                       Max(tDone["A"][w], HighestRefused(no, w, MAX_TS))]
         \* Remove refused ops from tVal and tWait (changes.ts lines 564-568)
         valAfterNo == [k \in KEYS |->
                         IF \E e \in no : e.key = k /\ tVal["A"][k] = e.op
                         THEN NONE
                         ELSE IF isNewStart THEN NONE ELSE tVal["A"][k]]
         waitAfterNo == tWait["A"] \ (no \cup okSent)
         \* Apply server ops (changes.ts lines 569-576)
         incoming == okSent \cup m.ops
         newVal == [k \in KEYS |->
                     IF \E e \in incoming : e.key = k /\ Later(e.op, valAfterNo[k])
                     THEN (CHOOSE e \in incoming : e.key = k /\ \A e2 \in incoming : e2.key = k => ~Later(e2.op, e.op)).op
                     ELSE valAfterNo[k]]
         \* Remove acknowledged writes and writes replaced by a later one
         \* (src/live/changes.ts:365, :572-575).
         newWait == DropSuperseded(
                      { e \in waitAfterNo : ~(e.op = newVal[e.key] /\ \E s \in incoming : s.key = e.key /\ s.op = e.op) },
                      valAfterNo, newVal)
         again == isNewStart \/ no # {}
         sureAll == AllOps(newVal) \ newWait
         newRefused == tRefused["A"] \cup no
         dMsg == IF again
                 THEN MakeDiskMsg("A", TRUE, m.start, m.at, sureAll, newWait, newRefused)
                 ELSE MakeDiskMsg("A", FALSE, m.start, m.at, incoming, {}, newRefused)
         postDisk == again \/ incoming # {}
         sendPending == m.kind = "hi" /\ newWait # {}
     IN
     /\ s2c' = Tail(s2c)
     /\ tStart' = [tStart EXCEPT !["A"] = m.start]
     /\ tAt' = [tAt EXCEPT !["A"] = m.at]
     /\ tVal' = [tVal EXCEPT !["A"] = newVal]
     /\ tWait' = [tWait EXCEPT !["A"] = newWait]
     /\ tDone' = [tDone EXCEPT !["A"] = newDone]
     /\ tRefused' = [tRefused EXCEPT !["A"] = newRefused]
     /\ confirmed' = confirmed \cup okSent
     /\ aConnected' = IF m.kind = "hi" THEN TRUE ELSE aConnected
     /\ IF sendPending
        THEN /\ aFlying' = Append(restFlying, newWait)
             /\ c2s' = Append(c2s, [kind |-> "ops", ops |-> newWait])
        ELSE /\ aFlying' = restFlying
             /\ UNCHANGED c2s
     /\ IF postDisk
        THEN /\ disk' = Append(disk, dMsg)
             /\ tSeen' = [tSeen EXCEPT !["A"] = @ \cup {Len(disk) + 1}]
        ELSE UNCHANGED <<disk, tSeen>>
     /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart,
                    tHeard, tFrom, tNextTs, aHiSent, refusedOps, written>>

\* 6. Tab t reads an unseen message from localStorage (equal.ts: hear)
TabRecvDisk(t) ==
  \E idx \in 1..Len(disk) :
    /\ idx \notin tSeen[t]
    /\ LET m == disk[idx]
           newDone == [w \in TABS |-> Max(tDone[t][w], m.done[w])]
           newRefused == tRefused[t] \cup m.no
           \* equal.ts line 35: if m.of >= r.root.o[1]
           sameOrNewer == m.of >= tStart[t]
           resetAt == IF sameOrNewer /\ m.of # tStart[t] THEN 0 ELSE tAt[t]
           resetHeard == IF sameOrNewer /\ m.of # tStart[t] THEN 0 ELSE tHeard[t]
           \* equal.ts line 37: only = m.all && m.at >= max(r.at, r.heard) && r.at < m.from
           only == sameOrNewer /\ m.all /\ m.at >= Max(resetAt, resetHeard) /\ resetAt < m.from
           isAll == only \/ (sameOrNewer /\ m.of # tStart[t])
           \* In "fixed-attempt" mode, also drop any local op that is a known refused write
           valAfterDone == [k \in KEYS |->
                             IF isAll THEN NONE
                             ELSE IF MODE = "fixed-attempt" /\ [key |-> k, op |-> tVal[t][k]] \in newRefused
                             THEN NONE
                             ELSE tVal[t][k]]
           waitAfterDone == IF MODE = "fixed-attempt"
                            THEN tWait[t] \ newRefused
                            ELSE tWait[t]
           sureOps == IF sameOrNewer THEN m.sure ELSE {}
           pendingOps == IF MODE = "fixed-attempt" THEN m.ops \ newRefused ELSE { e \in m.ops : ~(e.op.ts <= newDone[e.op.who]) }
           allIn == sureOps \cup pendingOps
           newVal == [k \in KEYS |->
                       IF \E e \in allIn : e.key = k /\ Later(e.op, valAfterDone[k])
                       THEN (CHOOSE e \in allIn : e.key = k /\ \A e2 \in allIn : e2.key = k => ~Later(e2.op, e.op)).op
                       ELSE valAfterDone[k]]
           \* Only the latest write for each key remains, and it replaces any
           \* earlier waiting write (src/live/changes.ts:365, :572-574).
           freshPending == { e \in pendingOps :
                               /\ Later(e.op, valAfterDone[e.key])
                               /\ e.op = newVal[e.key] }
           newWait == DropSuperseded(waitAfterDone \ sureOps, valAfterDone, newVal) \cup freshPending
           newAt == IF sameOrNewer /\ (only \/ m.from <= resetAt) THEN Max(resetAt, m.at) ELSE resetAt
           newHeard == IF sameOrNewer THEN Max(resetHeard, Max(m.to, m.at)) ELSE resetHeard
       IN
       /\ tSeen' = [tSeen EXCEPT ![t] = @ \cup {idx}]
       /\ tDone' = [tDone EXCEPT ![t] = newDone]
       /\ tRefused' = [tRefused EXCEPT ![t] = newRefused]
       /\ tStart' = [tStart EXCEPT ![t] = IF sameOrNewer THEN m.of ELSE tStart[t]]
       /\ tAt' = [tAt EXCEPT ![t] = newAt]
       /\ tHeard' = [tHeard EXCEPT ![t] = newHeard]
       /\ tFrom' = [tFrom EXCEPT ![t] = IF only THEN m.from ELSE tFrom[t]]
       /\ tVal' = [tVal EXCEPT ![t] = newVal]
       /\ tWait' = [tWait EXCEPT ![t] = newWait]
       \* If Tab A received fresh pending ops from Tab B and is connected, forward to server!
       /\ IF t = "A" /\ aConnected /\ freshPending # {}
          THEN /\ aFlying' = Append(aFlying, freshPending)
               /\ c2s' = Append(c2s, [kind |-> "ops", ops |-> freshPending])
          ELSE UNCHANGED <<aFlying, c2s>>
       /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                      tNextTs, aConnected, aHiSent, s2c, disk, refusedOps, written>>

Next ==
  \/ \E t \in TABS, k \in KEYS : TabWrite(t, k)
  \/ ServerRecv
  \/ ServerCrashRestart
  \/ TabAReconnect
  \/ TabARecvServer
  \/ \E t \in TABS : TabRecvDisk(t)

Spec == Init /\ [][Next]_vars

\* Quiescent state: connected, no messages in flight, all disk messages seen by both tabs
Quiescent ==
  /\ aConnected
  /\ c2s = <<>>
  /\ s2c = <<>>
  /\ tSeen["A"] = 1..Len(disk)
  /\ tSeen["B"] = 1..Len(disk)

\* Invariant 1: When quiesced, a refused key is gone everywhere (both Tab A and Tab B)
RefusedGoneEverywhere ==
  Quiescent => (tVal["A"]["secret"] = NONE /\ tVal["B"]["secret"] = NONE)

\* Invariant 2: When quiesced, both tabs converge with the server
TabsConvergeWithServer ==
  Quiescent => (tVal["A"] = sVal /\ tVal["B"] = sVal)

\* Invariant 3: Confirmed writes are never lost on server (even after crash/restart)
ConfirmedNeverLost ==
  \A e \in confirmed : sVal[e.key] = e.op \/ Later(sVal[e.key], e.op)

\* Invariant 4: When quiesced, no tab is still waiting to deliver a write to the
\* allowed key k1. Checked separately in LiveProtocol_v700_done.cfg (#742).
AllowedWritesSettled ==
  Quiescent => \A t \in TABS : \A e \in tWait[t] : e.key # "k1"

\* Invariant: when quiesced, every allowed write is on the server and in both
\* tabs, unless a later allowed write to the same key superseded it.
AllowedWriteNeverLost ==
  Quiescent =>
    \A e \in written :
      Allowed(e.key, e.op) =>
        \/ \E f \in written :
             /\ f.key = e.key
             /\ Allowed(f.key, f.op)
             /\ Later(f.op, e.op)
        \/ /\ sVal[e.key] = e.op
           /\ \A t \in TABS : tVal[t][e.key] = e.op

\* A specific case of AllowedWriteNeverLost: an allowed write is missing from
\* the server when another tab wrote a later, refused value to the same key (#741).
\* Any violation of this invariant also violates AllowedWriteNeverLost.
ConcurrentAllowedWriteNeverLost ==
  Quiescent =>
    ~ (\E e \in written, g \in written :
        /\ Allowed(e.key, e.op)
        /\ ~Allowed(g.key, g.op)
        /\ e.key = g.key
        /\ e.op.who # g.op.who
        /\ Later(g.op, e.op)
        /\ sVal[e.key] # e.op
        /\ ~Later(sVal[e.key], e.op)
        /\ ~\E h \in written :
             /\ h.key = e.key
             /\ Allowed(h.key, h.op)
             /\ Later(h.op, e.op))

=============================================================================
