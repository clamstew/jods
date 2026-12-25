---------------------------- MODULE StoreCore ----------------------------
(*
 * Faithful abstract TLA+ specification of Jods core single-store behavior
 * at clamstew/jods main commit 9ebb87513679ca3db7c1401221b523697d392171 (jods@4.10.0).
 *
 * Mode = "main"        : behaviour of main @ 9ebb87513 (jods@4.10.0, after PR #323 setState-in-batch fix):
 *     - an outer batch commit notifies global subscribers always, but a
 *       dependency-tracking subscriber only if a key it tracks changed during
 *       the batch (set.ts:91-94, src/batch/index.ts:109-123; CE-6 partially fixed)
 *     - skipInitialCall subscribers are added to globals (subscription.ts:318-325)
 *     - subscriber deps are re-tracked on every notification (subscription.ts:132-190)
 *     - a throwing initial subscribe() resets currentSubscriber/busy (finally) and
 *       unsubscribes the throwing subscriber (subscription.ts:291-339)
 *     - subscriber snapshots evaluate top-level computed() keys via
 *       snapshotForSubscriber / evaluatedWaveSnap (state.ts:77-102, subscription.ts:44-74)
 * Mode = "main_97921d84": behaviour of main @ 97921d84 (jods@3.4.0, before PR #323 CE-8 fix; kept for comparison)
 * Mode = "main_40597ec": behaviour of main @ 40597ec, before #94-#101 (kept for comparison)
 * Mode = "main_e857da1": behaviour of the earlier baseline e857da1 (kept for audit)
 *
 * Maps to:
 *   - src/core/store/core.ts (createStore)
 *   - src/core/store/signal.ts (createSignal, signalDeferral.d)
 *   - src/core/store/subscription.ts (subscribe_impl, notifySubscribersForProxySet)
 *   - src/core/store/state.ts (setState_impl 60-112, batch routing line 93, getState_impl 20-35)
 *   - src/core/store/traps/set.ts (setTrap)
 *   - src/core/store/traps/get.ts (getTrap 14-88)
 *   - src/core/store/traps/delete.ts (deletePropertyTrap 10-35; helpers.ts pruneIdleTombstones 111-127)
 *   - src/batch/index.ts (batch 191-225, beginBatch 228-235, commitBatch 237-252) + src/core/batch-hook.ts
 *   - src/core/store/store-meta.ts (STORE_GEN, STORE_QUIET)
 *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    Keys,          \* Set of top-level store keys, e.g. {"a", "b"}
    Vals,          \* Bounded set of primitive values, e.g. {0, 1}
    Subs,          \* Set of subscriber IDs, e.g. {"s1", "s2"}
    MaxBatchDepth, \* Maximum nested batch depth, e.g. 2
    MaxSteps,      \* Step bound for exhaustive finite state exploration
    Mode           \* "main" (= main @ 9ebb87513), "main_97921d84", "main_40597ec", or "main_e857da1"

\* Modes of a subscriber's read behavior:
\*   "key_a"   - reads store.a unconditionally
\*   "global"  - reads snapshot parameter only (no proxy reads -> globals)
\*   "cond"    - reads store.a, and if store.a = 1 also reads store.b (dynamic dep)
SubModes == {"key_a", "global", "cond"}

MainF4 == Mode \in {"main", "main_97921d84", "main_40597ec"}

VARIABLES
    val,              \* [Keys -> Vals \cup {-1}] (-1 = DELETED)
    prevVal,          \* [Keys -> Vals \cup {-1}] pb.value snapshot
    gen,              \* Nat: STORE_GEN counter
    quiet,            \* BOOLEAN: sc[STORE_QUIET]
    batchDepth,       \* 0..MaxBatchDepth: Len(batchStack)
    batchDirty,       \* BOOLEAN: whether current outer batch has changes.size > 0
    deferralDepth,    \* 0..1: notificationDeferralDepth
    active,           \* SUBSET Subs: sc.active
    busy,             \* SUBSET Subs: sc.busy
    deps,             \* [Subs -> SUBSET Keys]: sc.sd (recorded at initial call only)
    globals,          \* SUBSET Subs: sc.globals
    subMode,          \* [Subs -> SubModes \cup {"none"}]
    lastSeen,         \* [Subs -> [Keys -> Vals \cup {-1, -2}]] (-2 = UNSEEN)
    lastAction,       \* String tag of last action
    lastWaveNotified, \* SUBSET Subs notified in the most recent wave
    currentSub,       \* Subs \cup {"NONE"}: signal.ts currentSubscriber
    reentrantPending, \* BOOLEAN: inside a subscriber callback that will re-enter
    steps,            \* 0..MaxSteps
    selfReentered,    \* SUBSET Subs: specification variable; subscribers whose own re-entrant
                      \* write changed the store without re-notifying them (a global subscriber
                      \* on f4c60f9; busy subscribers on e857da1). Cleared when they are notified.
    skipBase,         \* [Subs -> val snapshot]: specification variable; for a skipInitialCall
                      \* subscriber that has not been notified yet, the store values at subscription
                      \* time (so LatestStateWhenIdle can tell "not yet called" from "missed write")
    batchChanged      \* SUBSET Keys: specification variable; top-level keys whose value actually
                      \* changed (or that were deleted) during the current outer batch. On main @
                      \* 35876335 the outer batch commit notifies a dependency-tracking subscriber
                      \* only if one of its tracked keys is in this set (set.ts:93-96 queues
                      \* queueStoreTrackersForKey only when the write changed the signal).

baseVars == <<val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
          active, busy, deps, globals, subMode, lastSeen, lastAction,
          lastWaveNotified, currentSub, reentrantPending, steps>>
vars == <<baseVars, selfReentered, skipBase, batchChanged>>

EffectiveDeps(s) ==
    IF subMode[s] = "key_a" THEN {"a"}
    ELSE IF subMode[s] = "cond" THEN
        IF val["a"] = 1 THEN {"a", "b"} ELSE {"a"}
    ELSE IF subMode[s] = "global" THEN Keys
    ELSE {}

EligibleForKey(k, oldVal, newVal) ==
    { s \in active :
        /\ s \notin busy
        /\ (k \in deps[s] \/ (s \in globals /\ oldVal # newVal)) }

\* f4c60f9: retrack() re-runs the subscriber on every notification and records
\* the keys it reads this time (subscription.ts:131-189). Only conditional
\* subscribers change their dependency set in this abstraction.
DepsAfterNotify(s, v) ==
    IF MainF4 /\ subMode[s] = "cond" THEN
        IF v["a"] = 1 THEN {"a", "b"} ELSE {"a"}
    ELSE deps[s]

EligibleForBatchFlush ==
    { s \in active : s \notin busy }

\* main @ 35876335 (#94-#101 stack, batch dep filter): the commit of an outer batch
\* always notifies global (snapshot-only) subscribers, even when nothing changed
\* (src/batch/index.ts:109-123 iterates sc.globals), but notifies a dependency-tracking
\* subscriber only if a key it tracks changed during the batch. An empty batch or a
\* batch whose writes were all no-ops therefore notifies globals only (CE-6 partial).
\* Modes before a2af28f notified every active subscriber at commit.
CommitNotify ==
    IF Mode = "main"
    THEN { s \in active : s \notin busy /\ (s \in globals \/ (deps[s] \cap batchChanged) # {}) }
    ELSE EligibleForBatchFlush

Init ==
    /\ val = [k \in Keys |-> 0]
    /\ prevVal = [k \in Keys |-> 0]
    /\ gen = 0
    /\ quiet = FALSE
    /\ batchDepth = 0
    /\ batchDirty = FALSE
    /\ deferralDepth = 0
    /\ active = {}
    /\ busy = {}
    /\ deps = [s \in Subs |-> {}]
    /\ globals = {}
    /\ subMode = [s \in Subs |-> "none"]
    /\ lastSeen = [s \in Subs |-> [k \in Keys |-> -2]]
    /\ lastAction = "Init"
    /\ lastWaveNotified = {}
    /\ currentSub = "NONE"
    /\ reentrantPending = FALSE
    /\ steps = 0
    /\ selfReentered = {}
    /\ skipBase = [s \in Subs |-> [k \in Keys |-> -2]]
    /\ batchChanged = {}

SubscribeNormal(s, mode) ==
    /\ steps < MaxSteps
    /\ s \notin active
    /\ ~reentrantPending
    /\ batchDepth = 0
    /\ active' = active \cup {s}
    /\ subMode' = [subMode EXCEPT ![s] = mode]
    /\ LET initDeps ==
           IF mode = "key_a" THEN {"a"}
           ELSE IF mode = "cond" THEN
               IF val["a"] = 1 THEN {"a", "b"} ELSE {"a"}
           ELSE {}
       IN
       /\ deps' = [deps EXCEPT ![s] = initDeps]
       /\ globals' = IF initDeps = {} THEN globals \cup {s} ELSE globals
    /\ lastSeen' = [lastSeen EXCEPT ![s] = val]
    /\ selfReentered' = selfReentered \ {s}
    /\ lastAction' = "SubscribeNormal"
    /\ lastWaveNotified' = {}
    /\ steps' = steps + 1
    /\ UNCHANGED <<val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
                   busy, currentSub, reentrantPending, skipBase, batchChanged>>

(*
 * SubscribeSkipInitial(s):
 * Models subscribe_impl(sub, ctx, { skipInitialCall: true }) (subscription.ts:96-103, 315-322).
 * Faithful detail: globals.add(s) is inside if (!options?.skipInitialCall), so s
 * gets empty deps AND is NOT added to globals!
 *)
SubscribeSkipInitial(s) ==
    /\ steps < MaxSteps
    /\ s \notin active
    /\ ~reentrantPending
    /\ batchDepth = 0
    /\ active' = active \cup {s}
    /\ subMode' = [subMode EXCEPT ![s] = "global"]
    /\ deps' = [deps EXCEPT ![s] = {}]
    \* f4c60f9 (subscription.ts:326-328): skipInitialCall adds s to globals.
    /\ globals' = IF MainF4 THEN globals \cup {s} ELSE globals
    /\ lastAction' = "SubscribeSkipInitial"
    /\ lastWaveNotified' = {}
    \* Not called yet: reset lastSeen to UNSEEN so a previous subscription's
    \* lastSeen cannot be mistaken for a missed write.
    /\ lastSeen' = [lastSeen EXCEPT ![s] = [k \in Keys |-> -2]]
    /\ skipBase' = [skipBase EXCEPT ![s] = val]
    /\ steps' = steps + 1
    /\ UNCHANGED <<val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
                   busy, currentSub, reentrantPending, selfReentered, batchChanged>>

SubscribeThrows(s, mode) ==
    /\ steps < MaxSteps
    /\ s \notin active
    /\ ~reentrantPending
    /\ batchDepth = 0
    /\ currentSub = "NONE"
    \* e857da1: no try/finally, currentSubscriber & busy leak, s stays active.
    \* f4c60f9: finally resets currentSubscriber/busy and s is unsubscribed.
    /\ active' = IF MainF4 THEN active ELSE active \cup {s}
    /\ busy' = IF MainF4 THEN busy ELSE busy \cup {s}
    /\ currentSub' = IF MainF4 THEN currentSub ELSE s
    /\ subMode' = IF MainF4 THEN subMode ELSE [subMode EXCEPT ![s] = mode]
    /\ lastAction' = "SubscribeThrows"
    /\ lastWaveNotified' = {}
    /\ steps' = steps + 1
    /\ UNCHANGED <<val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
                   deps, globals, lastSeen, reentrantPending, selfReentered, skipBase, batchChanged>>

Unsubscribe(s) ==
    /\ steps < MaxSteps
    /\ s \in active
    /\ ~reentrantPending
    /\ active' = active \ {s}
    /\ globals' = globals \ {s}
    /\ deps' = [deps EXCEPT ![s] = {}]
    /\ subMode' = [subMode EXCEPT ![s] = "none"]
    /\ lastAction' = "Unsubscribe"
    /\ lastWaveNotified' = {}
    /\ steps' = steps + 1
    /\ UNCHANGED <<val, prevVal, gen, quiet, batchDepth, batchDirty, deferralDepth,
                   busy, lastSeen, currentSub, reentrantPending, selfReentered, skipBase, batchChanged>>

ProxySetOutsideBatch(k, v) ==
    /\ steps < MaxSteps
    /\ batchDepth = 0
    /\ ~reentrantPending
    /\ LET oldV == val[k]
           changed == (oldV # v)
           newVal == [val EXCEPT ![k] = v]
           toNotify == IF changed /\ ~quiet THEN EligibleForKey(k, oldV, v) ELSE {}
       IN
       /\ val' = newVal
       /\ gen' = IF changed THEN gen + 1 ELSE gen
       /\ prevVal' = IF changed /\ ~quiet THEN newVal ELSE IF changed THEN val ELSE prevVal
       /\ lastSeen' = [s \in Subs |-> IF s \in toNotify THEN newVal ELSE lastSeen[s]]
       /\ selfReentered' = selfReentered \ toNotify
       /\ lastWaveNotified' = toNotify
       /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, newVal) ELSE deps[t]]
       /\ lastAction' = IF changed THEN "ProxySet" ELSE "ProxySetNoop"
       /\ steps' = steps + 1
       /\ UNCHANGED <<quiet, batchDepth, batchDirty, deferralDepth, active, busy,
                      globals, subMode, currentSub, reentrantPending, skipBase, batchChanged>>

ProxySetInsideBatch(k, v) ==
    /\ steps < MaxSteps
    /\ batchDepth > 0
    /\ ~reentrantPending
    /\ LET oldV == val[k]
           changed == (oldV # v)
       IN
       /\ val' = [val EXCEPT ![k] = v]
       /\ gen' = IF changed THEN gen + 1 ELSE gen
       /\ batchDirty' = TRUE
       /\ batchChanged' = IF changed THEN batchChanged \cup {k} ELSE batchChanged
       /\ lastAction' = "ProxySetInBatch"
       /\ lastWaveNotified' = {}
       /\ steps' = steps + 1
       /\ UNCHANGED <<prevVal, quiet, batchDepth, deferralDepth, active, busy,
                      deps, globals, subMode, lastSeen, currentSub, reentrantPending, selfReentered, skipBase>>

(*
 * SetStateCall(k, v):
 * Models store.setState({ [k]: v }) (src/core/store/state.ts:60-112).
 * Since PR #323 (commit f2956b61, Mode = "main"), when sc[STORE_QUIET] is true
 * (inside a batch), setState routes writes through the proxy so they join the
 * batch and defer notification until commit (CE-8 fixed).
 * In historical modes ("main_97921d84", "main_40597ec", "main_e857da1"),
 * setState notified immediately mid-batch (CE-8).
 *)
SetStateCall(k, v) ==
    /\ steps < MaxSteps
    /\ ~reentrantPending
    /\ val[k] # v
    /\ IF Mode = "main" /\ batchDepth > 0 THEN
           /\ val' = [val EXCEPT ![k] = v]
           /\ gen' = gen + 1
           /\ batchDirty' = TRUE
           /\ batchChanged' = batchChanged \cup {k}
           /\ lastWaveNotified' = {}
           /\ lastAction' = "SetStateInBatch"
           /\ steps' = steps + 1
           /\ UNCHANGED <<prevVal, quiet, batchDepth, deferralDepth, active, busy,
                          deps, globals, subMode, lastSeen, currentSub, reentrantPending, selfReentered, skipBase>>
       ELSE
           LET oldV == val[k]
               newVal == [val EXCEPT ![k] = v]
               toNotify == EligibleForKey(k, oldV, v)
           IN
           /\ val' = newVal
           /\ gen' = gen + 1
           /\ prevVal' = val
           /\ lastSeen' = [s \in Subs |-> IF s \in toNotify THEN newVal ELSE lastSeen[s]]
           /\ selfReentered' = selfReentered \ toNotify
           /\ lastWaveNotified' = toNotify
           /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, newVal) ELSE deps[t]]
           /\ lastAction' = IF batchDepth > 0 THEN "SetStateInBatch" ELSE "SetState"
           /\ steps' = steps + 1
           /\ UNCHANGED <<quiet, batchDepth, batchDirty, deferralDepth, active, busy,
                          globals, subMode, currentSub, reentrantPending, skipBase, batchChanged>>

ProxyDeleteOutsideBatch(k) ==
    /\ steps < MaxSteps
    /\ batchDepth = 0
    /\ ~reentrantPending
    /\ val[k] # -1
    /\ LET oldV == val[k]
           newVal == [val EXCEPT ![k] = -1]
           toNotify == IF ~quiet THEN EligibleForKey(k, oldV, -1) ELSE {}
       IN
       /\ val' = newVal
       /\ gen' = gen + 1
       /\ prevVal' = IF ~quiet THEN newVal ELSE prevVal
       /\ lastSeen' = [s \in Subs |-> IF s \in toNotify THEN newVal ELSE lastSeen[s]]
       /\ selfReentered' = selfReentered \ toNotify
       /\ lastWaveNotified' = toNotify
       /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, newVal) ELSE deps[t]]
       /\ lastAction' = "ProxyDelete"
       /\ steps' = steps + 1
       /\ UNCHANGED <<quiet, batchDepth, batchDirty, deferralDepth, active, busy,
                      globals, subMode, currentSub, reentrantPending, skipBase, batchChanged>>

BeginBatch ==
    /\ steps < MaxSteps
    /\ batchDepth < MaxBatchDepth
    /\ ~reentrantPending
    /\ batchDepth' = batchDepth + 1
    /\ quiet' = TRUE
    /\ deferralDepth' = IF batchDepth = 0 THEN 1 ELSE deferralDepth
    /\ batchChanged' = IF batchDepth = 0 THEN {} ELSE batchChanged
    /\ lastAction' = "BeginBatch"
    /\ lastWaveNotified' = {}
    /\ steps' = steps + 1
    /\ UNCHANGED <<val, prevVal, gen, batchDirty, active, busy, deps, globals,
                   subMode, lastSeen, currentSub, reentrantPending, selfReentered, skipBase, batchChanged>>

EndBatchNormal ==
    /\ batchDepth > 0
    /\ ~reentrantPending
    /\ IF batchDepth = 1 THEN
           LET toNotify == CommitNotify
           IN
           /\ batchDepth' = 0
           /\ quiet' = FALSE
           /\ deferralDepth' = 0
           /\ batchDirty' = FALSE
           /\ batchChanged' = {}
           /\ gen' = gen + 1
           /\ prevVal' = val
           /\ lastSeen' = [s \in Subs |-> IF s \in toNotify THEN val ELSE lastSeen[s]]
           /\ selfReentered' = selfReentered \ toNotify
           /\ lastWaveNotified' = toNotify
           /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, val) ELSE deps[t]]
           /\ lastAction' = IF batchDirty THEN "EndBatchFlush" ELSE "EndEmptyBatchFlush"
           /\ UNCHANGED <<val, active, busy, globals, subMode, currentSub, reentrantPending, steps, skipBase>>
       ELSE
           /\ batchDepth' = batchDepth - 1
           /\ lastAction' = "EndInnerBatch"
           /\ lastWaveNotified' = {}
           /\ UNCHANGED <<val, prevVal, gen, quiet, batchDirty, deferralDepth,
                          active, busy, deps, globals, subMode, lastSeen,
                          currentSub, reentrantPending, steps, selfReentered, skipBase, batchChanged>>

EndBatchThrows ==
    /\ batchDepth = 1
    /\ ~reentrantPending
    /\ LET toNotify == CommitNotify
       IN
       /\ batchDepth' = 0
       /\ quiet' = FALSE
       /\ deferralDepth' = 0
       /\ batchDirty' = FALSE
       /\ batchChanged' = {}
       /\ gen' = gen + 1
       /\ prevVal' = val
       /\ lastSeen' = [s \in Subs |-> IF s \in toNotify THEN val ELSE lastSeen[s]]
       /\ selfReentered' = selfReentered \ toNotify
       /\ lastWaveNotified' = toNotify
       /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, val) ELSE deps[t]]
       /\ lastAction' = "EndBatchThrows"
       /\ UNCHANGED <<val, active, busy, globals, subMode, currentSub, reentrantPending, steps, skipBase>>

ReentrantWriteStart(s, k, v) ==
    /\ steps < MaxSteps
    /\ batchDepth = 0
    /\ ~reentrantPending
    /\ s \in active
    /\ s \notin busy
    /\ ~quiet
    /\ val[k] # v
    /\ LET oldV == val[k]
           newVal == [val EXCEPT ![k] = v]
           \* The triggering write notifies every eligible subscriber, not just s;
           \* s is one of them and runs its callback, during which it writes again.
           notified == EligibleForKey(k, oldV, v)
       IN
       /\ s \in notified
       /\ val' = newVal
       /\ gen' = gen + 1
       /\ busy' = busy \cup {s}
       /\ lastSeen' = [x \in Subs |-> IF x \in notified THEN newVal ELSE lastSeen[x]]
       /\ selfReentered' = selfReentered \ notified
       /\ reentrantPending' = TRUE
       /\ lastAction' = "ReentrantStart"
       /\ lastWaveNotified' = notified
       /\ deps' = [t \in Subs |-> IF t \in notified THEN DepsAfterNotify(t, newVal) ELSE deps[t]]
       /\ steps' = steps + 1
       /\ UNCHANGED <<prevVal, quiet, batchDepth, batchDirty, deferralDepth,
                      active, globals, subMode, currentSub, skipBase, batchChanged>>

ReentrantWriteFinish(s, k2, v2) ==
    /\ reentrantPending
    /\ s \in busy
    /\ val[k2] # v2
    /\ LET oldV == val[k2]
           newVal == [val EXCEPT ![k2] = v2]
           \* f4c60f9 (subscription.ts:187-191, 233-253): a write made while a
           \* subscriber is running flags that subscriber (__rq) and, when its
           \* callback returns, trackingCallback runs it once more if the write
           \* notified it. A subscriber with own-store deps is notified when the
           \* re-entrant write touches a tracked key, so a key-tracking subscriber
           \* that reverts its own key is re-notified ([0,1,0] in JS). A global
           \* (snapshot-only) subscriber is not re-notified by its own re-entrant
           \* write in JS, so it is excluded here. The earlier baseline skipped
           \* busy subscribers without a follow-up.
           selfRenotified == IF MainF4 /\ s \notin globals /\ k2 \in deps[s]
                             THEN {s} ELSE {}
           toNotify == EligibleForKey(k2, oldV, v2) \cup selfRenotified
       IN
       /\ val' = newVal
       /\ gen' = gen + 1
       /\ prevVal' = newVal
       /\ busy' = busy \ {s}
       /\ lastSeen' = [x \in Subs |-> IF x \in toNotify THEN newVal ELSE lastSeen[x]]
       /\ selfReentered' = IF s \in toNotify THEN (selfReentered \ toNotify)
                          ELSE (selfReentered \ toNotify) \cup {s}
       /\ reentrantPending' = FALSE
       /\ lastAction' = "ReentrantFinish"
       /\ lastWaveNotified' = toNotify
       /\ deps' = [t \in Subs |-> IF t \in toNotify THEN DepsAfterNotify(t, newVal) ELSE deps[t]]
       /\ UNCHANGED <<quiet, batchDepth, batchDirty, deferralDepth, active,
                      globals, subMode, currentSub, steps, skipBase, batchChanged>>

Next ==
    \/ \E s \in Subs, m \in SubModes : SubscribeNormal(s, m)
    \/ \E s \in Subs : SubscribeSkipInitial(s)
    \/ \E s \in Subs, m \in SubModes : SubscribeThrows(s, m)
    \/ \E s \in Subs : Unsubscribe(s)
    \/ \E k \in Keys, v \in Vals : ProxySetOutsideBatch(k, v)
    \/ \E k \in Keys, v \in Vals : ProxySetInsideBatch(k, v)
    \/ \E k \in Keys, v \in Vals : SetStateCall(k, v)
    \/ \E k \in Keys : ProxyDeleteOutsideBatch(k)
    \/ BeginBatch
    \/ EndBatchNormal
    \/ EndBatchThrows
    \/ \E s \in Subs, k \in Keys, v \in Vals : ReentrantWriteStart(s, k, v)
    \/ \E s \in Subs, k2 \in Keys, v2 \in Vals : ReentrantWriteFinish(s, k2, v2)

Spec == Init /\ [][Next]_vars /\ WF_vars(EndBatchNormal) /\ WF_vars(\E s \in Subs, k2 \in Keys, v2 \in Vals : ReentrantWriteFinish(s, k2, v2))

TypeOK ==
    /\ val \in [Keys -> Vals \cup {-1}]
    /\ gen \in Nat
    /\ quiet \in BOOLEAN
    /\ batchDepth \in 0..MaxBatchDepth
    /\ deferralDepth \in 0..1
    /\ active \subseteq Subs
    /\ busy \subseteq Subs
    /\ globals \subseteq Subs

NoNotifyAfterUnsub ==
    lastWaveNotified \subseteq active

CleanFlagsWhenIdle ==
    (batchDepth = 0 /\ ~reentrantPending) => (busy = {} /\ quiet = FALSE /\ deferralDepth = 0 /\ currentSub = "NONE")

NoSpuriousEmptyBatchNotify ==
    (lastAction = "EndEmptyBatchFlush") => (lastWaveNotified = {})

NoNotifyOnThrowingBatch ==
    (lastAction = "EndBatchThrows") => (lastWaveNotified = {})

NoNotifyInsideBatch ==
    (batchDepth > 0) => (lastWaveNotified = {})

\* A skipInitialCall subscriber has lastSeen = -2 (never called) until its first
\* notification; that is fine only while the store still holds its initial values.
LatestStateWhenIdle ==
    (batchDepth = 0 /\ ~reentrantPending /\ busy = {}) =>
        \A s \in active : \A k \in EffectiveDeps(s) :
            \/ lastSeen[s][k] = val[k]
            \/ (MainF4 /\ lastSeen[s][k] = -2 /\ val[k] = skipBase[s][k])
            \/ s \in selfReentered

EventuallyBatchCompletes ==
    (batchDepth > 0) ~> (batchDepth = 0)

=============================================================================
