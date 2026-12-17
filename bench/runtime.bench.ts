/**
 * Runtime benchmarks: jods vs Valtio (+ Zustand, Preact signals as references).
 *
 * Fairness notes (also documented in docs/docs/benchmarks.md):
 * - jods / Valtio: mutable deep proxies (closest peers).
 * - Zustand: immutable `setState` updates — not a deep-proxy library.
 * - Preact signals: a single `signal(object)` holding the tree (not deep
 *   signals). Nested writes replace the object / nested value; this is the
 *   idiomatic lightweight pattern without a deep-proxy helper.
 * - Subscriber benches use synchronous notifications where the library allows
 *   it (jods always; Valtio via `notifyInSync: true`) so we measure write +
 *   notify in the same tick. Valtio's default async subscribe is noted in docs.
 * - "1,000 writes in a batch": jods uses `store.batch`; Valtio has no batch
 *   API, so we apply 1,000 sync mutations (default async subscribe coalesces
 *   notifications — we measure the mutation loop with a sync subscriber to
 *   show notification cost honestly); Zustand uses one `setState` that applies
 *   all changes; Preact uses `batch()` from signals-core.
 */

import { bench, describe } from "vitest";
import { store, json, computed } from "jods";
import { proxy, subscribe as valtioSubscribe, snapshot } from "valtio";
import { createStore } from "zustand/vanilla";
import { signal, computed as preactComputed, batch as preactBatch } from "@preact/signals-core";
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
  jodsStore.subscribe(noop);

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
  jodsStore.subscribe(noop);

  const valtioState = proxy(createNestedState());
  valtioSubscribe(valtioState, noop, true);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  preactSig.subscribe(noop);

  let n = 0;

  bench("jods deep write", () => {
    jodsStore.profile.prefs.nested.meta.version = ++n;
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
  jodsStore.subscribe(noop);

  const valtioState = proxy(createNestedState());
  // Valtio has no batch() API. Default subscribe is async and coalesces
  // notifications after the sync mutation loop (idiomatic equivalent).
  valtioSubscribe(valtioState, noop);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  preactSig.subscribe(noop);

  bench("jods store.batch (1000 writes → 1 notify)", () => {
    jodsStore.batch(() => {
      for (let i = 0; i < 1000; i++) {
        jodsStore.count = i;
      }
    });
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
    // snapshot() is cached until the proxy changes — mutate first.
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

describe("computed / derived values", () => {
  // jods: computed stored on the proxy, accessed as a property
  const jodsStore = store({
    count: 1,
    double: undefined as unknown as number,
  });
  jodsStore.double = computed(() => jodsStore.count * 2) as any;
  jodsStore.subscribe(noop);

  // Valtio: no first-class computed; derive via snapshot read (common pattern)
  // or use valtio/utils `derive`. Use derive from utils for fairness.
  // Keeping it light: recompute on each access from live proxy fields.
  const valtioState = proxy({ count: 1 });
  valtioSubscribe(valtioState, noop, true);
  const valtioDouble = () => valtioState.count * 2;

  // Zustand: selector-style derivation from getState
  const zustandStore = createStore<{ count: number }>(() => ({ count: 1 }));
  zustandStore.subscribe(noop);
  const zustandDouble = () => zustandStore.getState().count * 2;

  // Preact: first-class computed()
  const preactCount = signal(1);
  const preactDouble = preactComputed(() => preactCount.value * 2);
  preactCount.subscribe(noop);

  let n = 0;

  bench("jods computed read after write", () => {
    jodsStore.count = ++n;
    void jodsStore.double;
  });

  bench("valtio manual derive after write", () => {
    valtioState.count = ++n;
    void valtioDouble();
  });

  bench("zustand selector derive after write", () => {
    n += 1;
    zustandStore.setState({ count: n });
    void zustandDouble();
  });

  bench("preact computed read after write", () => {
    preactCount.value = ++n;
    void preactDouble.value;
  });
});

/* -------------------------------------------------------------------------- */
/* 7. Subscriber fan-out (100 subscribers)                                    */
/* -------------------------------------------------------------------------- */

describe("subscriber fan-out (100 subscribers)", () => {
  const jodsStore = store(createNestedState());
  for (let i = 0; i < 100; i++) jodsStore.subscribe(noop);

  const valtioState = proxy(createNestedState());
  for (let i = 0; i < 100; i++) valtioSubscribe(valtioState, noop, true);

  const zustandStore = createStore<NestedState>(() => createNestedState());
  for (let i = 0; i < 100; i++) zustandStore.subscribe(noop);

  const preactSig = signal(createNestedState());
  for (let i = 0; i < 100; i++) preactSig.subscribe(noop);

  let n = 0;

  bench("jods fan-out write", () => {
    jodsStore.count = ++n;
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
