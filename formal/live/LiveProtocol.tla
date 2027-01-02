---------------------------- MODULE LiveProtocol ----------------------------
(*
 * Abstract TLA+ model of jods/live at c8287b6a2d09d7a02a43f48986c4e923a0480c26.
 * See README.md for the mapping to src/live, the bounds and the limitations.
 *
 * Modes:
 *   "v700"          - pre-fix behavior (3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f).
 *                     Tabs do not send refusal decisions to other tabs, and a
 *                     refusal raises r.done and drops superseded pending writes.
 *   "fixed-attempt" - pre-fix partial attempt: tabs send the set of refused
 *                     writes and peers remove those writes from their values
 *                     and waiting sets, without keeping overwritten pending
 *                     writes. Still violates the invariants.
 *   "fixed"         - post-fix behavior at c8287b6a2d09d7a02a43f48986c4e923a0480c26
 *                     (#740, #741, #742, #752): tabs propagate exact refused
 *                     ops in out (r.x), do not raise r.n (done) on refusal,
 *                     keep overwritten pending writes of other tabs in wait and
 *                     same-tab overwritten writes in kept, restore them on
 *                     refusal, and resend remaining wait ops to the server.
 *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  MODE,           \* "v700", "fixed-attempt", or "fixed"
  MAX_TS,         \* max op timestamp (e.g. 2)
  MAX_RESTARTS,   \* max server restarts (e.g. 1)
  VALUE_REFUSALS, \* TRUE: k1 writes with a value above 1 are also refused
  MAX_DISK,       \* max messages stored in localStorage log (e.g. 6)
  ALLOW_SECRET    \* FALSE restricts writes to k1 (used for deeper MAX_TS bounds)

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
ASSUME ALLOW_SECRET \in BOOLEAN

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
  tKept,        \* [TABS -> SUBSET [key: KEYS, op: Op]] (kept in src/live/changes.ts:229, MODE="fixed")
  tDone,        \* [TABS -> [TABS -> Nat]]  (r.n: highest decided/refused ts per tab)
  tRefused,     \* [TABS -> SUBSET [key: KEYS, op: Op]]  (r.x: exact refused ops, MODE in {"fixed-attempt", "fixed"})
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
          tStart, tAt, tHeard, tFrom, tVal, tWait, tKept, tDone, tRefused, tNextTs,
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
  /\ tKept = [t \in TABS |-> {}]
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

ASSUME MODE \in {"v700", "fixed-attempt", "fixed"}

\* Helper: build a DiskMsg from tab t (src/live/equal.ts:10-13)
MakeDiskMsg(t, isAll, ofStart, atNum, sureSet, opsSet, outSet) ==
  [ fromTab |-> t,
    all     |-> isAll,
    of      |-> ofStart,
    from    |-> IF isAll THEN tFrom[t] ELSE Max(atNum, tHeard[t]),
    at      |-> atNum,
    to      |-> Max(atNum, tHeard[t]),
    sure    |-> sureSet,
    ops     |-> opsSet,
    done    |-> EmptyDone,
    no      |-> IF MODE \in {"fixed-attempt", "fixed"} THEN outSet ELSE {} ]

\* Highest refusal timestamp for one sender, or 0 if there is none.
\* Pre-fix page.ts raised r.done on refusal; fixed page.ts:57-58 does not.
RECURSIVE HighestRefused(_, _, _)
HighestRefused(no, w, n) ==
  IF n = 0 THEN 0
  ELSE IF \E e \in no : e.op.who = w /\ e.op.ts = n THEN n
  ELSE HighestRefused(no, w, n - 1)

\* Pre-fix put() removed any replaced op from wait.
DropSuperseded(waiting, before, after) ==
  {e \in waiting : ~ (after[e.key] # before[e.key] /\ Later(after[e.key], e.op))}

\* Helper: latest op for key k in S that is strictly later than baseOp, or baseOp
LatestFor(k, baseOp, S) ==
  IF \E e \in S : e.key = k /\ Later(e.op, baseOp)
  THEN (CHOOSE e \in S : e.key = k /\ \A e2 \in S : e2.key = k => ~Later(e2.op, e.op)).op
  ELSE baseOp

\* Helper: prune wait or kept entries superseded by a confirmed current value
\* (src/live/changes.ts:635-642).
PruneConfirmed(set, valMap, waiting) ==
  { had \in set :
      ~(valMap[had.key] # NONE
        /\ ~Later(had.op, valMap[had.key])
        /\ [key |-> had.key, op |-> valMap[had.key]] \notin waiting) }

\* Helper: all ops currently in val map (excluding NONE)
AllOps(valMap) == { [key |-> k, op |-> valMap[k]] : k \in { kk \in KEYS : valMap[kk] # NONE } }

\* 1. A tab writes locally to key k (src/live/changes.ts:380-395, 443-451)
MaxTsIn(valMap) == Max(valMap["k1"].ts, valMap["secret"].ts)

TabWrite(t, k) ==
  /\ (ALLOW_SECRET \/ k = "k1")
  /\ Max(tNextTs[t], MaxTsIn(tVal[t]) + 1) <= MAX_TS
  /\ Len(disk) < MAX_DISK
  /\ LET nextT == Max(tNextTs[t], MaxTsIn(tVal[t]) + 1)
         op == [ts |-> nextT, who |-> t, val |-> nextT]
         entry == [key |-> k, op |-> op]
         oldOp == tVal[t][k]
         oldEntry == [key |-> k, op |-> oldOp]
         newVal == [tVal[t] EXCEPT ![k] = op]
         \* Fixed put() (changes.ts:387-390): same-tab replaced pending write moves
         \* to kept; another tab's pending write stays in wait.
         newKept == IF MODE = "fixed" /\ oldOp # NONE /\ oldOp.who = t /\ oldEntry \in tWait[t]
                    THEN tKept[t] \cup {oldEntry}
                    ELSE tKept[t]
         newWait == IF MODE = "fixed"
                    THEN (IF oldOp # NONE /\ oldOp.who = t THEN tWait[t] \ {oldEntry} ELSE tWait[t]) \cup {entry}
                    ELSE { e \in tWait[t] : e.key # k } \cup {entry}
         dMsg == MakeDiskMsg(t, FALSE, tStart[t], tAt[t], {}, {entry}, tRefused[t])
     IN
     /\ tNextTs' = [tNextTs EXCEPT ![t] = nextT + 1]
     /\ tVal' = [tVal EXCEPT ![t] = newVal]
     /\ tWait' = [tWait EXCEPT ![t] = newWait]
     /\ tKept' = [tKept EXCEPT ![t] = newKept]
     /\ disk' = Append(disk, dMsg)
     /\ tSeen' = [tSeen EXCEPT ![t] = @ \cup {Len(disk) + 1}]
     /\ IF t = "A" /\ aConnected
        THEN /\ aFlying' = Append(aFlying, {entry})
             /\ c2s' = Append(c2s, [kind |-> "ops", ops |-> {entry}])
        ELSE UNCHANGED <<aFlying, c2s>>
     /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                    tStart, tAt, tHeard, tFrom, tDone, tRefused, aConnected, aHiSent, s2c, refusedOps>>
     /\ written' = written \cup {entry}

\* 2. Server processes a client message from Tab A (src/live/serve.ts:93-150)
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
                            tStart, tAt, tHeard, tFrom, tVal, tWait, tKept, tDone, tRefused, tNextTs,
                            aConnected, aHiSent, aFlying, disk, tSeen, refusedOps, written>>
        ELSE
          LET acc == { e \in m.ops : Allowed(e.key, e.op) /\ Later(e.op, sVal[e.key]) }
              newVal == [k \in KEYS |->
                          IF \E e \in acc : e.key = k
                          THEN (CHOOSE e \in acc : e.key = k /\ \A e2 \in acc : e2.key = k => ~Later(e2.op, e.op)).op
                          ELSE sVal[k]]
              \* A repeat of the write the server already has is known, not refused;
              \* any op that is not the final value at its key (including an earlier
              \* allowed op superseded within the same batch) is put in no
              \* (src/live/serve.ts:107-110, :126 and :142).
              rej == { e \in m.ops : newVal[e.key] # e.op }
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
                            tStart, tAt, tHeard, tFrom, tVal, tWait, tKept, tDone, tRefused, tNextTs,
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
                 tStart, tAt, tHeard, tFrom, tVal, tWait, tKept, tDone, tRefused, tNextTs,
                 disk, tSeen, refusedOps, written>>

\* 4. Tab A reconnects and sends hi (src/live/page.ts:36-40)
TabAReconnect ==
  /\ ~aConnected
  /\ ~aHiSent
  /\ aHiSent' = TRUE
  /\ aFlying' = <<{}>>
  /\ c2s' = Append(c2s, [kind |-> "hi", hi |-> tStart["A"], at |-> tAt["A"]])
  /\ UNCHANGED <<sStart, sAt, sVal, sFile, sFileStart, confirmed,
                 tStart, tAt, tHeard, tFrom, tVal, tWait, tKept, tDone, tRefused, tNextTs,
                 aConnected, s2c, disk, tSeen, refusedOps, written>>

\* 5. Tab A receives server reply (src/live/page.ts:56-71, changes.ts:602-662, equal.ts:17-25)
TabARecvServer ==
  /\ Len(s2c) > 0
  /\ Len(disk) < MAX_DISK
  /\ LET m == Head(s2c)
         sent == IF m.ok /\ Len(aFlying) > 0 THEN Head(aFlying) ELSE {}
         restFlying == IF m.ok /\ Len(aFlying) > 0 THEN Tail(aFlying) ELSE aFlying
         no == m.no
         okSent == sent \ no
         isNewStart == m.start # tStart["A"]
         \* Pre-fix page.ts raised r.done on refusal; fixed page.ts:57-58 leaves r.n unchanged.
         newDone == IF MODE = "fixed"
                    THEN tDone["A"]
                    ELSE [w \in TABS |-> Max(tDone["A"][w], HighestRefused(no, w, MAX_TS))]
         newRefused == tRefused["A"] \cup no
         \* Remove refused ops from tVal, tWait, tKept (changes.ts:609-617)
         valAfterNo == [k \in KEYS |->
                         IF \E e \in no : e.key = k /\ tVal["A"][k] = e.op
                         THEN NONE
                         ELSE IF isNewStart THEN NONE ELSE tVal["A"][k]]
         waitAfterNo == tWait["A"] \ (no \cup okSent)
         keptAfterNo == tKept["A"] \ no
         \* Apply server ops, skipping known refused ops in fixed mode (changes.ts:618-626)
         incoming == IF MODE = "fixed" THEN (okSent \cup m.ops) \ newRefused ELSE okSent \cup m.ops
         valAfterIn == [k \in KEYS |-> LatestFor(k, valAfterNo[k], incoming)]
         waitAfterIn == { e \in waitAfterNo : ~(e.op = valAfterIn[e.key] /\ \E s \in incoming : s.key = e.key /\ s.op = e.op) }
         \* Fixed mode (changes.ts:627-634): on refusal, restore latest kept op per key
         \* into val and wait, then restore any later op still in wait.
         restoredKept == IF MODE = "fixed" /\ no # {}
                         THEN { e \in keptAfterNo :
                                  /\ Later(e.op, valAfterIn[e.key])
                                  /\ \A e2 \in keptAfterNo : e2.key = e.key => ~Later(e2.op, e.op) }
                         ELSE {}
         valAfterKept == [k \in KEYS |-> LatestFor(k, valAfterIn[k], restoredKept)]
         waitAfterKept == waitAfterIn \cup restoredKept
         keptAfterRestore == keptAfterNo \ restoredKept
         valAfterWait == IF MODE = "fixed" /\ no # {}
                         THEN [k \in KEYS |-> LatestFor(k, valAfterKept[k], waitAfterKept)]
                         ELSE valAfterIn
         demotedByWait == IF MODE = "fixed" /\ no # {}
                          THEN { [key |-> k, op |-> valAfterKept[k]] :
                                   k \in { kk \in KEYS :
                                             /\ valAfterWait[kk] # valAfterKept[kk]
                                             /\ valAfterKept[kk] # NONE
                                             /\ valAfterKept[kk].who = valAfterWait[kk].who
                                             /\ [key |-> kk, op |-> valAfterKept[kk]] \in waitAfterKept } }
                          ELSE {}
         waitAfterRestore == waitAfterKept \ demotedByWait
         keptAfterWait == keptAfterRestore \cup demotedByWait
         \* Final val, wait, kept: in fixed mode prune entries superseded by a confirmed
         \* value (changes.ts:635-642); in pre-fix modes drop superseded wait entries.
         newVal == IF MODE = "fixed" THEN valAfterWait ELSE valAfterIn
         newWait == IF MODE = "fixed"
                    THEN PruneConfirmed(waitAfterRestore, newVal, waitAfterRestore)
                    ELSE DropSuperseded(waitAfterIn, valAfterNo, valAfterIn)
         newKept == IF MODE = "fixed"
                    THEN PruneConfirmed(keptAfterWait, newVal, waitAfterRestore)
                    ELSE tKept["A"]
         again == isNewStart \/ no # {}
         sureAll == AllOps(newVal) \ newWait
         dMsg == IF again
                 THEN MakeDiskMsg("A", TRUE, m.start, m.at, sureAll, newWait, newRefused)
                 ELSE MakeDiskMsg("A", FALSE, m.start, m.at, incoming, {}, newRefused)
         postDisk == again \/ incoming # {}
         \* Fixed page.ts:64,68: resend remaining wait ops on hi OR after a refusal.
         sendPending == IF MODE = "fixed"
                        THEN (m.kind = "hi" \/ no # {}) /\ newWait # {}
                        ELSE m.kind = "hi" /\ newWait # {}
     IN
     /\ s2c' = Tail(s2c)
     /\ tStart' = [tStart EXCEPT !["A"] = m.start]
     /\ tAt' = [tAt EXCEPT !["A"] = m.at]
     /\ tVal' = [tVal EXCEPT !["A"] = newVal]
     /\ tWait' = [tWait EXCEPT !["A"] = newWait]
     /\ tKept' = [tKept EXCEPT !["A"] = newKept]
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

\* 6. Tab t reads an unseen message from localStorage (src/live/equal.ts:26-57, changes.ts:602-662)
TabRecvDisk(t) ==
  \E idx \in 1..Len(disk) :
    /\ idx \notin tSeen[t]
    /\ LET m == disk[idx]
           newDone == [w \in TABS |-> Max(tDone[t][w], m.done[w])]
           newRefused == tRefused[t] \cup m.no
           \* equal.ts:40: if m.of >= r.root.o[1]
           sameOrNewer == m.of >= tStart[t]
           resetAt == IF sameOrNewer /\ m.of # tStart[t] THEN 0 ELSE tAt[t]
           resetHeard == IF sameOrNewer /\ m.of # tStart[t] THEN 0 ELSE tHeard[t]
           \* equal.ts:43: only = m.all && m.at >= max(r.at, r.h) && r.at < m.from
           only == sameOrNewer /\ m.all /\ m.at >= Max(resetAt, resetHeard) /\ resetAt < m.from
           isAll == only \/ (sameOrNewer /\ m.of # tStart[t])
           \* --- Fixed mode: Step A: m.out triggers r.take([], side, true, m.out) (equal.ts:34-38) ---
           outTriggers == MODE = "fixed" /\ m.no # {} /\
                          (m.no \ tRefused[t] # {} \/ \E k \in KEYS : [key |-> k, op |-> tVal[t][k]] \in m.no)
           vOutDrop == [k \in KEYS |->
                         IF [key |-> k, op |-> tVal[t][k]] \in m.no THEN NONE ELSE tVal[t][k]]
           wOutDrop == tWait[t] \ m.no
           kOutDrop == tKept[t] \ m.no
           outRestoredKept == { e \in kOutDrop :
                                  /\ Later(e.op, vOutDrop[e.key])
                                  /\ \A e2 \in kOutDrop : e2.key = e.key => ~Later(e2.op, e.op) }
           vOutKept == [k \in KEYS |-> LatestFor(k, vOutDrop[k], outRestoredKept)]
           wOutKept == wOutDrop \cup outRestoredKept
           kOutRest == kOutDrop \ outRestoredKept
           vOutWait == [k \in KEYS |-> LatestFor(k, vOutKept[k], wOutKept)]
           outDemoted == { [key |-> k, op |-> vOutKept[k]] :
                             k \in { kk \in KEYS :
                                       /\ vOutWait[kk] # vOutKept[kk]
                                       /\ vOutKept[kk] # NONE
                                       /\ vOutKept[kk].who = vOutWait[kk].who
                                       /\ [key |-> kk, op |-> vOutKept[kk]] \in wOutKept } }
           wOutPre == wOutKept \ outDemoted
           kOutPre == kOutRest \cup outDemoted
           v1 == IF outTriggers THEN vOutWait ELSE tVal[t]
           w1 == IF outTriggers THEN PruneConfirmed(wOutPre, v1, wOutPre) ELSE tWait[t]
           k1 == IF outTriggers THEN PruneConfirmed(kOutPre, v1, wOutPre) ELSE tKept[t]
           \* --- Fixed mode: Step B: m.sure applied with sure=true (equal.ts:48, changes.ts:618-642) ---
           sureOpsFixed == IF sameOrNewer THEN m.sure \ newRefused ELSE {}
           v2Base == IF isAll THEN EmptyVal ELSE v1
           v2 == IF sameOrNewer THEN [k \in KEYS |-> LatestFor(k, v2Base[k], sureOpsFixed)] ELSE v1
           w2Pre == IF sameOrNewer
                    THEN { e \in w1 : ~(e.op = v2[e.key] /\ \E s \in sureOpsFixed : s.key = e.key /\ s.op = e.op) }
                    ELSE w1
           w2 == IF sameOrNewer THEN PruneConfirmed(w2Pre, v2, w2Pre) ELSE w1
           k2 == IF sameOrNewer THEN PruneConfirmed(k1, v2, w2Pre) ELSE k1
           \* --- Fixed mode: Step C: m.ops applied with sure=false (equal.ts:55, changes.ts:618-626) ---
           pendingOpsFixed == { e \in m.ops : e \notin newRefused /\ ~(e.op.ts <= newDone[e.op.who]) }
           v3 == [k \in KEYS |-> LatestFor(k, v2[k], pendingOpsFixed)]
           freshFixed == { e \in pendingOpsFixed : Later(e.op, v2[e.key]) /\ e.op = v3[e.key] }
           \* put() (changes.ts:387-389) moves a replaced same-tab pending op from wait to kept
           replacedSameWho == { [key |-> k, op |-> v2[k]] :
                                  k \in { kk \in KEYS :
                                            /\ v3[kk] # v2[kk]
                                            /\ v2[kk] # NONE
                                            /\ v2[kk].who = v3[kk].who
                                            /\ [key |-> kk, op |-> v2[kk]] \in w2 } }
           \* changes.ts:625 keeps a pending loser in wait while the later op is still waiting
           pendingLosers == { e \in pendingOpsFixed :
                                /\ e \notin freshFixed
                                /\ Later(v3[e.key], e.op)
                                /\ [key |-> e.key, op |-> v3[e.key]] \in (w2 \cup freshFixed) }
           w3 == (w2 \ replacedSameWho) \cup freshFixed \cup pendingLosers
           k3 == k2 \cup replacedSameWho
           \* --- Pre-fix modes ("v700" and "fixed-attempt") ---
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
           newValOld == [k \in KEYS |-> LatestFor(k, valAfterDone[k], allIn)]
           freshOld == { e \in pendingOps : Later(e.op, valAfterDone[e.key]) /\ e.op = newValOld[e.key] }
           newWaitOld == DropSuperseded(waitAfterDone \ sureOps, valAfterDone, newValOld) \cup freshOld
           \* --- Select fixed vs pre-fix results ---
           newVal == IF MODE = "fixed" THEN v3 ELSE newValOld
           newWait == IF MODE = "fixed" THEN w3 ELSE newWaitOld
           newKept == IF MODE = "fixed" THEN k3 ELSE tKept[t]
           freshPending == IF MODE = "fixed" THEN freshFixed ELSE freshOld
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
       /\ tKept' = [tKept EXCEPT ![t] = newKept]
       \* If Tab A received fresh pending ops from Tab B and is connected, forward to server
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

\* Invariant 5: When quiesced, no tab is still waiting to deliver any write.
AllWritesSettled ==
  Quiescent => \A t \in TABS : tWait[t] = {}

\* Invariant 6: When quiesced, every allowed write is on the server and in both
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

\* Reachability sanity check (expected to be violated by fixed-ts3-reach):
\* proves that fixed-ts3 actually reaches Quiescent with >= 3 writes and ts = 3.
NoQuiescentTs3WithThreeWrites ==
  ~(Quiescent /\ Cardinality(written) >= 3 /\ \E e \in written : e.op.ts = 3)

=============================================================================
