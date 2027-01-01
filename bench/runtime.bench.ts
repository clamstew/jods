/**
 * Runtime benchmarks: jods vs Valtio (+ Zustand, Preact signals as references).
 *
 * Fairness notes (also documented in docs/docs/benchmarks.md):
 * - jods / Valtio: mutable deep proxies (closest peers).
 * - Zustand: immutable `setState` updates, not a deep-proxy library.
 * - Preact signals: a single `signal(object)` holding the tree (not deep
 *   signals). Nested writes replace the object / nested value; this is the
 *   idiomatic lightweight pattern without a deep-proxy helper.
 * - Subscriber benches use synchronous notifications where the library allows
 *   it (Valtio via `notifyInSync: true`) so we measure write + notify in the
 *   same tick. Valtio's default async subscribe is noted in docs.
 * - jods 7.0 has no `store.subscribe()`. These benches use `onUpdate(store, fn)`
 *   from `jods`. `onUpdate` coalesces notifications into a microtask, so each
 *   jods iteration that writes and expects subscribers to run calls `flush()`
 *   (also from `jods`) at the end. That counts the notify work in the same
 *   turn, the same way the other libraries' sync subscribers do.
 * - "1,000 writes in a batch": jods uses `batch(store, fn)` from `jods/batch`; Valtio has no batch
 *   API, so we apply 1,000 sync mutations (default async subscribe coalesces
 *   notifications, we measure the mutation loop with a sync subscriber to
 *   show notification cost honestly); Zustand uses one `setState` that applies
 *   all changes; Preact uses `batch()` from signals-core.
 * - Computed: like-for-like suite compares jods / Preact / valtio-reactive
 *   `computed` with and without a subscriber. Manual Valtio function + Zustand
 *   selector are a separate "reference ceiling" suite, not peer computed engines.
 */

import { bench, describe } from "vitest";
import { store, json, computed, onUpdate, flush } from "jods";
import { batch } from "jods/batch";
import { proxy, subscribe as valtioSubscribe, snapshot } from "valtio";
import { computed as valtioReactiveComputed } from "valtio-reactive";
import { createStore } from "zustand/vanilla";
import {
  signal,
  computed as preactComputed,
  batch as preactBatch,
} from "@preact/signals-core";
import { createNestedState, type NestedState } from "./fixtures";

function noop() {
  /* subscriber sink */
}

/* -------------------------------------------------------------------------- */
/* 1. Store creation                                                          */
/* -------------------------------------------------------------------------- */

describe("store creation (medium nested object)", () => {
  bench("jods store()", () => {
    store(createNestedState());
  });

  bench("valtio proxy()", () => {
    proxy(createNestedState());
  });

  bench("zustand createStore()", () => {
    createStore<NestedState>(() => createNestedState());
  });

  bench("preact signal()", () => {
    signal(createNestedState());
  });
});

/* -------------------------------------------------------------------------- */
/* 2. Shallow write + sync subscriber notification                            */
/* -------------------------------------------------------------------------- */

describe("shallow write + subscriber notification", () => {
  const jodsStore = store(createNestedState());
  onUpdate(jodsStore, noop);

  const valtioState = proxy(createNestedState());
  valtioSubscribe(valtioState, noop, true /* notifyInSync */);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  // effect-like fan-in: read .value in a manual subscribe via Signal's
  // subscribe API (signals-core Signal has .subscribe).
  preactSig.subscribe(noop);

  let n = 0;

  bench("jods shallow write", () => {
    jodsStore.count = ++n;
    flush();
  });

  bench("valtio shallow write (sync notify)", () => {
    valtioState.count = ++n;
  });

  bench("zustand setState shallow", () => {
    n += 1;
    zustandStore.setState({ count: n });
  });

  bench("preact signal shallow write", () => {
    n += 1;
    preactSig.value = { ...preactSig.value, count: n };
  });
});

/* -------------------------------------------------------------------------- */
/* 3. Deep nested write                                                       */
/* -------------------------------------------------------------------------- */

describe("deep nested write", () => {
  const jodsStore = store(createNestedState());
  onUpdate(jodsStore, noop);

  const valtioState = proxy(createNestedState());
  valtioSubscribe(valtioState, noop, true);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  preactSig.subscribe(noop);

  let n = 0;

  bench("jods deep write", () => {
    jodsStore.profile.prefs.nested.meta.version = ++n;
    flush();
  });

  bench("valtio deep write (sync notify)", () => {
    valtioState.profile.prefs.nested.meta.version = ++n;
  });

  bench("zustand deep write (immutable)", () => {
    n += 1;
    const prev = zustandStore.getState();
    zustandStore.setState({
      profile: {
        ...prev.profile,
        prefs: {
          ...prev.profile.prefs,
          nested: {
            ...prev.profile.prefs.nested,
            meta: { ...prev.profile.prefs.nested.meta, version: n },
          },
        },
      },
    });
  });

  bench("preact deep write (replace tree)", () => {
    n += 1;
    const prev = preactSig.value;
    preactSig.value = {
      ...prev,
      profile: {
        ...prev.profile,
        prefs: {
          ...prev.profile.prefs,
          nested: {
            ...prev.profile.prefs.nested,
            meta: { ...prev.profile.prefs.nested.meta, version: n },
          },
        },
      },
    };
  });
});

/* -------------------------------------------------------------------------- */
/* 4. 1,000 writes in a batch                                                 */
/* -------------------------------------------------------------------------- */

describe("1,000 writes in a batch", () => {
  const jodsStore = store(createNestedState());
  onUpdate(jodsStore, noop);

  const valtioState = proxy(createNestedState());
  // Valtio has no batch() API. Default subscribe is async and coalesces
  // notifications after the sync mutation loop (idiomatic equivalent).
  valtioSubscribe(valtioState, noop);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  preactSig.subscribe(noop);

  bench("jods batch(store, fn) (1000 writes → 1 notify)", () => {
    batch(jodsStore, () => {
      for (let i = 0; i < 1000; i++) {
        jodsStore.count = i;
      }
    });
    flush();
  });

  bench("valtio 1000 writes (async coalesce, no batch API)", () => {
    for (let i = 0; i < 1000; i++) {
      valtioState.count = i;
    }
  });

  bench("zustand 1000 setState calls (no batch API)", () => {
    for (let i = 0; i < 1000; i++) {
      zustandStore.setState({ count: i });
    }
  });

  bench("preact batch() 1000 signal writes", () => {
    preactBatch(() => {
      for (let i = 0; i < 1000; i++) {
        preactSig.value = { ...preactSig.peek(), count: i };
      }
    });
  });
});

/* -------------------------------------------------------------------------- */
/* 5. Snapshot / JSON serialization                                           */
/* -------------------------------------------------------------------------- */

describe("snapshot / json serialization", () => {
  const jodsStore = store(createNestedState());
  const valtioState = proxy(createNestedState());
  const zustandStore = createStore<NestedState>(() => createNestedState());
  const preactSig = signal(createNestedState());

  let n = 0;

  bench("jods json()", () => {
    // Mutate so each call does real work (mirrors post-update snapshotting).
    jodsStore.count = ++n;
    json(jodsStore);
  });

  bench("valtio snapshot() after write", () => {
    // snapshot() is cached until the proxy changes, mutate first.
    valtioState.count = ++n;
    snapshot(valtioState);
  });

  bench("zustand structuredClone(getState())", () => {
    // getState() is O(1); clone to approximate a serializable snapshot.
    n += 1;
    zustandStore.setState({ count: n });
    structuredClone(zustandStore.getState());
  });

  bench("preact structuredClone(signal.value)", () => {
    n += 1;
    preactSig.value = { ...preactSig.peek(), count: n };
    structuredClone(preactSig.peek());
  });
});

/* -------------------------------------------------------------------------- */
/* 6. Computed / derived values                                               */
/* -------------------------------------------------------------------------- */

/**
 * Like-for-like: first-class memoized computed engines only.
 *
 * - jods `computed`
 * - Preact signals `computed`
 * - valtio-reactive `computed` (Valtio's maintained computed helper;
 *   vanilla Valtio has no built-in memoized compute)
 *
 * Each library is measured with and without a root subscriber so notify
 * overhead is visible separately from recompute cost.
 *
 * Manual / selector derive (not memoized engines) live in the next suite and
 * are labeled as ceilings, not peer comparisons.
 */
describe("computed engines (like-for-like)", () => {
  // jods: computed stored on the proxy
  const jodsWithSub = store({
    count: 1,
    double: undefined as unknown as number,
  });
  jodsWithSub.double = computed(() => jodsWithSub.count * 2) as any;
  onUpdate(jodsWithSub, noop);

  const jodsNoSub = store({
    count: 1,
    double: undefined as unknown as number,
  });
  jodsNoSub.double = computed(() => jodsNoSub.count * 2) as any;

  // Preact: first-class computed()
  const preactCountWithSub = signal(1);
  const preactDoubleWithSub = preactComputed(
    () => preactCountWithSub.value * 2
  );
  preactCountWithSub.subscribe(noop);

  const preactCountNoSub = signal(1);
  const preactDoubleNoSub = preactComputed(() => preactCountNoSub.value * 2);

  // Valtio via valtio-reactive: memoized computed proxy (not a plain function)
  const valtioWithSub = proxy({ count: 1 });
  const valtioDerivedWithSub = valtioReactiveComputed({
    double: () => valtioWithSub.count * 2,
  });
  valtioSubscribe(valtioWithSub, noop, true);

  const valtioNoSub = proxy({ count: 1 });
  const valtioDerivedNoSub = valtioReactiveComputed({
    double: () => valtioNoSub.count * 2,
  });

  let n = 0;

  bench("jods computed read after write (1 subscriber)", () => {
    jodsWithSub.count = ++n;
    void jodsWithSub.double;
    flush();
  });

  bench("jods computed read after write (no subscribers)", () => {
    jodsNoSub.count = ++n;
    void jodsNoSub.double;
  });

  bench("preact computed read after write (1 subscriber)", () => {
    preactCountWithSub.value = ++n;
    void preactDoubleWithSub.value;
  });

  bench("preact computed read after write (no subscribers)", () => {
    preactCountNoSub.value = ++n;
    void preactDoubleNoSub.value;
  });

  bench("valtio-reactive computed read after write (1 subscriber)", () => {
    valtioWithSub.count = ++n;
    void valtioDerivedWithSub.double;
  });

  bench("valtio-reactive computed read after write (no subscribers)", () => {
    valtioNoSub.count = ++n;
    void valtioDerivedNoSub.double;
  });
});

/**
 * Reference ceilings: plain function / selector reads. These are NOT memoized
 * computed engines, keep them labeled so they are not compared head-to-head
 * with jods `computed`.
 */
describe("manual derive (not like-for-like; reference ceiling)", () => {
  const valtioState = proxy({ count: 1 });
  valtioSubscribe(valtioState, noop, true);
  const valtioDouble = () => valtioState.count * 2;

  const zustandStore = createStore<{ count: number }>(() => ({ count: 1 }));
  zustandStore.subscribe(noop);
  const zustandDouble = () => zustandStore.getState().count * 2;

  let n = 0;

  bench("valtio manual function after write", () => {
    valtioState.count = ++n;
    void valtioDouble();
  });

  bench("zustand selector after setState", () => {
    n += 1;
    zustandStore.setState({ count: n });
    void zustandDouble();
  });
});

/* -------------------------------------------------------------------------- */
/* 7. Subscriber fan-out (100 subscribers)                                    */
/* -------------------------------------------------------------------------- */

describe("subscriber fan-out (100 subscribers)", () => {
  let calls = 0;
  // A new function each time: jods and Zustand keep the same function only once.
  const subscriber = () => () => {
    calls++;
  };

  const jodsStore = store(createNestedState());
  for (let i = 0; i < 100; i++) onUpdate(jodsStore, subscriber());

  const valtioState = proxy(createNestedState());
  for (let i = 0; i < 100; i++) valtioSubscribe(valtioState, subscriber(), true);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  for (let i = 0; i < 100; i++) zustandStore.subscribe(subscriber());

  const preactSig = signal(createNestedState());
  for (let i = 0; i < 100; i++) preactSig.subscribe(subscriber());

  let n = 0;

  bench("jods fan-out write", () => {
    jodsStore.count = ++n;
    flush();
  });

  bench("valtio fan-out write (sync notify)", () => {
    valtioState.count = ++n;
  });

  bench("zustand fan-out setState", () => {
    n += 1;
    zustandStore.setState({ count: n });
  });

  bench("preact fan-out write", () => {
    n += 1;
    preactSig.value = { ...preactSig.value, count: n };
  });
});
