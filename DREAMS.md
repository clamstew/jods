# Jods Dreams Log

Running log of ideas, scratch-branch experiments, measurements, and dead ends from the daily jods dream runs.
This file lives ONLY on the `cursor/dreams` scratch branch — never merge it to `main`.

---

## 2026-12-29 - React Compiler + render benchmark on published `jods@6.1.0`, and PR #654 (`20c8eb2`)

Survey: `main` @ `2591d40` = **jods@6.1.0** on npm (#607 fine-grained `useJods` + `Symbol.dispose` merged). Open PRs: #654, #656 (draft), #659 (draft), #168 (draft).
Harness (no repo checkout, npm packages only): React 19.3.1, react-dom 19.3.1, babel-plugin-react-compiler 1.0.0, jsdom 31.3.0, Node 24.24.0, valtio 3.0.0-alpha.0 and 2.3.2, zustand 5.1.1. React in development mode (needed for `act()`), same for every library. Medians of 5.

### 1. React Compiler (#637) on 6.1.0 - **Fixed (9 of 9)**

- The 9 cases from #637 pass with the compiler on and off on 6.1.0 and on #654. 5.2.1 in the same harness: 8 of 9 off, 4 of 9 on.
- Commented on #637 (closing is Clay's call): https://github.com/clamstew/jods/issues/637#issuecomment-8181314331

### 2. Per-row tracked reads and `items.map()` - **Big win in #654, plus an O(n^2) regression found and a one-line fix**

Per-row: 1,000 rows each call `useJods(state)` and read `items[index].text`, one row changes.

| | rows rendered | one update | mount |
| --- | ---: | ---: | ---: |
| 6.1.0 | 1,000 | 5,414 ms | 5,973 ms |
| #654 @ `20c8eb2` | 1 | 3.5 ms | 29 ms |
| valtio 3 alpha, `useSnapshot` per row | 3 (3 updates) | 5.7 ms (3 updates) | 49 ms |

Cause in 6.1.0: reading `items` deep-clones the whole array per row and compares with deep `same()`.

Parent list: parent calls `useJods(state)`, maps `items` into row components, one row edited 100 times.

| | 100 updates | mount |
| --- | ---: | ---: |
| 6.1.0 | 4,180 ms | 38 ms |
| #654 @ `20c8eb2` | **48,368 ms** | 477 ms |
| #654 + array `has` patch | 3,227 ms | 30 ms |
| valtio 3 alpha | 1,343 ms | 33 ms |
| zustand 5.1.1 per-row selector | 79 ms | 21 ms |

- Hunch: `Array.prototype.map` calls `HasProperty` per index, and the tracker's `has` trap calls `note()` -> `Reflect.ownKeys(o)` (O(n)), so O(n^2) per render.
- Patch tried on the built `dist/track-*` only: for arrays, `has` records `length` instead of the key set. 9/9 compiler cases still pass, per-row stays 1 row, siblings stay 100 renders / ~16 ms.
- Not checked: repo test suite, size, Preact (shares `track()`), arrays with holes.
- Commented on #654: https://github.com/clamstew/jods/pull/654#issuecomment-8181313663

### Sizes (esbuild minify, react external, gzip -9)

| what an app imports | gzip |
| --- | ---: |
| jods 6.1.0 `{ store }` + `useJods` | 4,175 B (4.2 kB) |
| valtio 3.0.0-alpha.0 `proxy` + `useSnapshot` | 4,721 B (4.7 kB) |
| valtio 2.3.2 | 2,493 B (2.5 kB) |
| zustand 5.1.1 `create` | 401 B |

### Takeaways and next dream ideas

- Parent-held lists still re-render every row on one row change (same as valtio). Zustand per-row selectors are ~40x faster there. A docs recipe (row components call `useJods` themselves) or a cheap per-item path could close the gap.
- No new issue opened. Both findings belong on #637 and #654.

---

## 2026-12-28 - `jods/preact` Fine-Grained Tracking + Core Array Mutation Benchmark (`jods@5.2.1` / `next`)

Survey: `main` @ `a4f7ae0` = **jods@5.2.1** (`{ store }` **3,437 B** / limit 3,450 B; `full main` **5,100 B** / limit 5,100 B - 0 B headroom). `next` @ `92ef9e1` = `{ store }` **2,872 B** / limit 2,950 B, `full main` **4,162 B** / limit 4,250 B, `jods/react` **7,634 B** / limit 8,600 B, `jods/preact` **7,364 B** / limit 7,450 B (86 B headroom).

### 1. Automatic fine-grained `useJods` for `jods/preact` on `next` - **Strong win (+97 B gzip, 50x fewer renders; caught a `next` subscribe edge case)**

- **Scratch branch:** `cursor/dream-preact-fg` (`28e4c15`, off `next` @ `92ef9e1`; committed locally in `/workspace/jods-dream-1228`, push pending GitHub credentials)
- **GitHub:** Commented on #605 (also applies to draft PR #607)
- **Why:** `useJodsPreact.ts` still does whole-store `useState` + `useEffect`. Porting the thin read-tracking Proxy from #605/#607 eliminates sibling re-renders in Preact with zero selector API.
- **How:** Single flat `[path, val, ...]` array stored via `useState([])` (no `useRef` import), inline tracking Proxy `t(o, p)` with shared computed-resolver `c(v)`, and `store.subscribe(..., { skipInitialCall: true })`.
- **Important edge-case catch for #605/#607 on `next`:** Because `store.subscribe(fn, { skipInitialCall: true })` on `next` (#598) switches the watcher from `whole(w, s)` to only the keys read during `fn()`, returning early on the first changed leaf (or adding a new conditional branch on a later render) drops later/newly-read keys unless `fn()` calls `store.getState()` to keep watching the whole store. Covered by two new regression tests.
- **Size-golf (3-attempt cap reached; stopped at best = Attempt 2):**
  - Baseline (`next` @ `92ef9e1`): `preact entry` **7,364 B** (limit 7,450 B)
  - Initial prototype: **7,534 B** (+170 B)
  - Attempt 1 (flat `[path, val]` ref array + `for..of`): **7,483 B** (+119 B)
  - Attempt 2 (drop `useRef`, `useState([])`, inline `t` + `c`): **7,461 B** (**+97 B**, 11 B over 7,450 B cap - kept)
  - Attempt 3 (`[[r], u]` + `let f = 0` dropping `skipInitialCall`): **7,476 B** (+112 B - reverted)

| Entry | `next` @ `92ef9e1` | Prototype (`28e4c15`) | Delta | CI limit |
| --- | ---: | ---: | ---: | ---: |
| `{ store }` | 2,872 B (2.87 kB) | 2,872 B (2.87 kB) | **0 B** | 2.95 kB (PASS) |
| `full main` | 4,162 B (4.16 kB) | 4,162 B (4.16 kB) | **0 B** | 4.25 kB (PASS) |
| `jods/preact` | 7,364 B (7.36 kB) | **7,461 B (7.46 kB)** | **+97 B** | 7.45 kB (**+11 B over**) |

- **Render benchmark:** 50 siblings x 100 updates to one key = **100** active renders / **0** untouched sibling renders (**50x** reduction vs 5,000 whole-store renders).
- **Tests:** `pnpm test:fast:quiet` **2,904 passed**, 9 skipped (203 files passed, including 28 Preact tests with 4 new fine-grained + regression tests); `pnpm type-check` pass.

### 2. Core array mutation cost benchmark on `main` (`jods@5.2.1`) - **Diagnostic win (already 1-notification batched; 100x-720x faster than Valtio; no core change needed)**

- **Tested:** `main` @ `a4f7ae0` (`jods@5.2.1`), `NODE_ENV=production`, vs `valtio@2.3.2` (`valtio/vanilla`) and plain JS. Also verified `next` @ `92ef9e1` keeps the same `mutators` fast-path.
- **Finding:** `Node.get` in `src/core/store/engine.ts` already intercepts all 9 native array mutators (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, `fill`, `copyWithin`), runs `v.apply(o, args)` directly on the raw array, and emits **1** `wake()` notification. No native array mutator fans out into per-index notifications.

**Notification counts (N=100, 1 sync subscriber):**

| Operation | jods calls | Valtio (sync) calls |
| --- | ---: | ---: |
| `push(1)` | **1** | 1 |
| `unshift(1)` | **1** | 101 |
| `splice(50, 1, 999)` | **1** | 1 |
| `splice(10, 10)` | **1** | 91 |
| `sort()` | **1** | 100 |
| `reverse()` | **1** | 100 |
| `filter`-reassign | **1** | 1 |
| `for`-loop 100 index writes (unbatched) | 99 | 99 |

**Timing (median of 7 runs, N=1,000, 1 subscriber, `NODE_ENV=production`):**

| Benchmark | plain JS | jods (0 sub) | jods (1 sub) | Valtio (sync) | Valtio (async) | jods vs Valtio (sync) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `push + pop` (10k pairs) | 0.15 ms | 7.65 ms | **22.00 ms** | 26.84 ms | 22.51 ms | **1.22x faster** |
| `unshift + shift` (1k pairs) | 0.13 ms | 0.98 ms | **2.14 ms** | 1,543.99 ms | 1,368.98 ms | **~720x faster** |
| `splice(500, 1, 99)` (2k) | 0.07 ms | 1.24 ms | **2.02 ms** | 1.69 ms | 1.70 ms | 1.20x slower |
| `reverse()` (2k) | 1.62 ms | 2.46 ms | **3.63 ms** | 1,508.97 ms | 1,377.71 ms | **~415x faster** |
| `sort(a - b)` (200) | 2.46 ms | 2.63 ms | **3.00 ms** | 298.85 ms | 268.56 ms | **~100x faster** |
| `filter`-reassign nums (500) | 5.16 ms | 73.19 ms | **81.07 ms** | 390.02 ms | 387.79 ms | **~4.8x faster** |
| `filter`-reassign objs (200) | 3.13 ms | 50.03 ms | **49.82 ms** | 256.60 ms | 264.91 ms | **~5.1x faster** |

- **Takeaway:** No core fix needed and no GitHub issue opened. The only minor micro-gaps are 1-element `splice` (per-call mutator closure + `args.map(raw)`) and `filter`-reassign (~14x vs plain JS due to `has`+`get` Proxy traps per element, though still ~5x faster than Valtio). With 0 B headroom on `full main` (`5,100 / 5,100 B`), spending bytes here is not justified.

### Open question for Clay

**For 6.0 (`next`), is bumping the `jods/preact` size-limit cap by ~100 B (7.45 kB -> 7.55 kB) acceptable to ship automatic fine-grained `useJods` (+97 B, 50x fewer renders) alongside React (#605/#607)?**

---

## 2026-12-27 — `Symbol.dispose` + Fine-Grained `useJods` on 6.0 `next` (`jods@5.2.0` / next)

Survey: `main` @ `d0fdcb37e` = **jods@5.2.0** (`{ store }` **3,437 B** / limit 3,450; `full main` **5,100 B** / limit 5,100 — zero headroom). `next` @ `042e48896` (#598 fine-grained `onUpdate`/`subscribe`) = `{ store }` **2,871 B**, `full main` **4,548 B**, `jods/react` **8,385 B**. Open PRs: #601 (formal re-pin), #562 (sync delete-wins → retargeted/related to 6.0), #168 (draft mirror). Avoided re-dreaming: memo-getters (#578), 100-subs (#487), WC context/ancestor (#579/#586), sync delete-wins (#562).

### Finding 0 (survey): 3 kB `{ store }` is already true on `next`

| Entry | `main` 5.2.0 | `next` (#598) | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | 3,437 B | **2,871 B** | **−566 B** |
| full main | 5,100 B | 4,548 B | −552 B |
| `jods/react` | 8,937 B | 8,385 B | −552 B |
| `jods/element` | 3,130 B | 2,604 B | −526 B |

Aspirational **3.0 kB** `{ store }` is **already achieved** on `next` without further size-golf (closes the practical goal of closed #102 for 6.0). Hard rule ≤ 4.0 kB remains satisfied with ~579 B headroom on the 3.45 kB CI line.

### 1. `Symbol.dispose` on `subscribe()` unsubscribe — **Actionable on `next`; blocked on 5.2.0 main**

- **Scratch branches:** `cursor/dream-dispose-8649` (`203b3ea1b`, off `main`); also included on `cursor/dream-react-next-fg-8649` (`e8f01a818`, off `next`)
- **GitHub:** #606 (advances #85; Clay: “good idea, wrong moment” on 3.x — revisit with room on next)
- **Why:** `using stop = store.subscribe(...)` / `onUpdate` matches modern JS cleanup; agents forget manual `stop()`. `onUpdate` already delegates to `subscribe`, so one attach covers both.
- **How:** `const off = () => stop(w); if (Symbol.dispose) off[Symbol.dispose] = off; return off;` (no polyfill).
- **Size-golf:** 3 attempts on main. Best = attempt 1 (`if (Symbol.dispose)`).

| Build | `{ store }` before → after | Δ | CI |
| --- | ---: | ---: | --- |
| `main` 5.2.0 | 3,437 → **3,459** | **+22 B** | **FAIL** (limit 3,450; full main 5,100 → 5,121) |
| `next` | 2,871 → **2,891** | **+20 B** | **PASS** (headroom ~559 B) |

- **Tests:** 4 new in `dispose.test.ts` (call, attachment, double dispose, `onUpdate` share). On next tip: `pnpm test:fast:quiet` **2883 passed**, 9 skipped.
- **Takeaway:** Ship with 6.0 / `next` (room). On 5.2.0, either wait or use a tree-shakeable helper (0 B on `{ store }` until imported) — in-core attach cannot fit the 13 B headroom.

### 2. Automatic fine-grained `useJods` on `next` — **Strong win vs Dec-18 dream (+85 B vs +707 B)**

- **Scratch branch:** `cursor/dream-react-next-fg-8649` (`e8f01a818`, off `next` @ `042e48896`); **draft PR:** #607 (base `next`)
- **GitHub:** #605 (advances #132; supersedes size trade-off vs closed draft #561 selectors, +157 B, over react/preact caps)
- **Why:** 5.x `useJods` is whole-store `useState`+`useEffect`. Dec-18 dream (#132) got ~50× fewer sibling renders at **+707 B**. Optional selectors (#561) were **+157 B** but need agent-written selectors (footguns). On `next`, core subscribe is already fine-grained (#598); a thin read-tracking Proxy + leaf `Object.is` check + `useSyncExternalStore` is enough.
- **How:** During render, Proxy records paths/values; `store.subscribe(fn, { skipInitialCall: true })` compares leaves and bumps a version for `useSyncExternalStore`. Returns a live tracking proxy (computed auto-invoked). No `proxy-compare`.
- **Measurements:**

| Metric | `next` baseline | Prototype | Δ |
| --- | ---: | ---: | ---: |
| `jods/react` gzip | 8,385 B (with dispose: 8,403) | **8,488 B** | **+85 B** useJods-only (all limits pass) |
| `{ store }` | 2,871 | 2,891 (dispose only) | 0 B from useJods |
| 50 siblings × 100 updates to one key | (whole-store would be 5,000) | **100** active / **0** untouched | ~50× |

- **Tests:** 2 new fine-grained tests + full `src/__tests__/frameworks/react` (30) + `test:fast` **2883 passed**.
- **Caveats:** Whole-object handoff (`const u = state.user` without reading fields) does not see in-place nested writes (Valtio-class). Requires React 18+ `useSyncExternalStore`. Preact not updated this run.
- **Takeaway:** Prefer automatic tracking on 6.0 at **+85 B** over selectors (+157 B, agent footguns) or the old +707 B design. Pair with #598 landing.

### Open question for Clay

**For 6.0, ship automatic fine-grained `useJods` (+85 B, no selectors) together with `Symbol.dispose` on subscribe (+20 B), now that `{ store }` is 2.87 kB on `next`?**

---

## 2026-12-26 — Memoized Native Getters in `store()` + Zero-Budget-Increase 100-Sub Fast Path (`jods@5.0.3`)

Two core experiments off `main` @ `95ee241` (`jods@5.0.3`, `{ store }` `3,323 B`, `full main` `4,995 B` / `5,000 B`):

### 1. Memoized Native JS Getters in `store({ ... })` — **Promising (Issue #578)**
- **Scratch branch:** `cursor/dream-memo-getters` (`e48f03393ebfc524f82c6b1072d3e6bdd6c140bd`)
- **GitHub issue:** #578
- **Why:** Native `get total() { return this.items.reduce(...); }` in `jods@5.0.3` has zero imports and clean `tsc --strict` inference (no `TS7022`), making it the most natural API for humans and AI agents, but it re-evaluates on every read. `computed()` is cached but adds `+437 B` gzip and fails `tsc --strict` without manual return-type annotations.
- **How:** Lazy pull-memoization in `createStore()` reusing `G.gen`, `watch()`, and `changed()` already in `{ store }` (no `computed()` import, no `Source.w` attachment, replays `w.l` into `G.cur.l` and borrows `G.cur.deep` for `Slot` compatibility).
- **Measurements:**
  - **Size (`size-limit --json`, 3 golf passes):** `{ store }` `3,323 → 3,457 B` (**+134 B**, vs `+437 B` for `computed()`); `full main` `4,995 → 5,125 B` (+130 B). Over current `3.35 kB` / `5.0 kB` CI limits.
  - **Microbench (`NODE_ENV=production`, 100k reads, median of 9):**
    - Heavy getter (50-iter loop): 0-write `306.5 → 7.7 ms` (**~40×**); unrelated-key writes `350.6 → 35.9 ms` (**~10×**).
    - Trivial getter (`this.a + 100`): 0-write `12.7 → 7.3 ms` (**1.7×**); unrelated-key writes `39.9 → 35.8 ms` (**1.1×**).
  - **Tests:** `pnpm test` **196 files, 2,799 passed** (13 new tests in `memo-getters.test.ts`); `type-check` pass.
- **Trade-offs / open question for Clay:** Ship `+134 B` in 5.x (bump budget) or hold for 6.0 once dropping `Slot` / moving `diff` opens headroom? Also: stable object identity for derived arrays/objects, no `Object.is` result-equality wake suppression, single-slot `this` cache.

### 2. Zero-Limit-Increase 100-Subscriber & Unsubscribed-Write Fast Path — **Diagnostic Win (Commented on #487)**
- **Scratch branch:** `cursor/dream-100-subs-fast` (`128abf87f7d0a8fee32619ea0175cae55d0c6e07`)
- **GitHub issue:** Commented on #487
- **What fit under existing `.size-limit.json` limits (`full main` had only 5 B headroom):**
  1. `tell()`: cache `from.w` itself in `from.ks` when `who.length * 2 >= from.w.size` (eliminates per-write `[...who].filter(noted)`).
  2. `subscribe()`: hoist inner `watch` callback once per subscription.
  3. `isOpen`: `!!batches[0]`.
- **What was dropped (over 5 B `full main` headroom):** `relink` for-loop (`+12–18 B`), 0-subscriber `wake()` fast path (`+16–29 B`).
- **Measurements:**
  - **Size:** `{ store }` `3,323 → 3,327 B` (**+4 B**), `full main` `4,995 → 4,998 B` (**+3 B**). All `size-limit` checks pass unchanged.
  - **Benchmarks (`NODE_ENV=production`, median ops/sec):** 100 subs same key `50.6k → 54.2k` (**1.07×**); 0-sub plain write `3.54M → 3.87M` (**1.10×**); computed read-after-write `1.52M → 1.64M` (**1.08×**).
  - **Tests:** `pnpm test` **195 files, 2,786 passed**; `type-check` pass.
- **Takeaway:** Fixing `tell()` + closure hoisting only gives +7% on #487; the remaining ~5.5× gap vs Valtio is structural (per-notify `changed` + `watch` + `relink`) and further hot-path work is headroom-blocked until `full main` gets breathing room.

## 2026-12-21 - Core Hot-Path Zero-Waste Diet

- **Direction:** Remove per-read/per-write heap allocations and redundant bookkeeping in `src/core/store/` so jods can match or beat Valtio on shallow write + sync notify and deep nested write (and improve fan-out / batch / store creation), without public API changes and at **≤ 0 B** gzip delta on `{ store }`.
- **Scratch branch:** `cursor/dream-hot-path-perf` (commit `89779875322a6651b0caa51949442506c79a619d`, off `main` @ `98cac592e4584c7017559314db20bd7f12cc3093`). No PR (dream-only).
- **GitHub issues:** advances #177 (moonshot writes/sec research) and #68 (close the gap with Valtio).
- **Why (verified hunches):**
  - Nested `get` always allocated a `notifyParent` closure (and path string) even on `proxiedCache` hits — the dominant cost on `store.profile.prefs.nested.meta.version = ++n` after warm proxies.
  - `setTrap` called `isComputed` twice and used `Reflect.set` on plain targets.
  - Broader subscription ideas (lazy `pb` when `active.size===0`, skip `evaluatedWaveSnap` wrapper, inverted `key→Set<sub>` index, version-counter `notified` Set) were prototyped then **dropped** for size and/or correctness (#197 `pe` lockstep, pending-computed overlap with `sd`/`globals`).

### What landed (kept)

1. **`makeReactiveImpl`:** `notifyParent` arg may be a parent bubble **fn** or a **signal bump tuple**; the notify closure is built **only on cache miss**. Nested / root gets pass `localSignal || notify` / `signal` so warm deep hops skip the per-read closure.
2. **`setTrap`:** cache `isComputed(value)` once; plain-target writes use direct assignment instead of `Reflect.set`.
3. **`bench/vitest.config.ts`:** put `jods/batch` alias before bare `jods` so `pnpm bench:runtime` resolves again.

### What was tried and dropped (size / risk)

| Idea | Result |
| --- | --- |
| Zero-subscriber in-place `pb` mutate (skip COW) | Correctness-sensitive; benches all have subscribers — dropped |
| `evaluatedWaveSnap` shell reuse + `e:1` on `STORE_SNAP` | Worked after `#197` `pe` fix, but **+29 B** gzip — dropped to hit 0 B |
| Hoisted `trackOwn` + API `key.length` gate | Net size up without enough shallow gain — dropped |
| Inline non-array `writeSignals` (duplicate array branches) | Size regression — dropped |
| Skip `notified` Set when only one notify bucket | Unsafe vs pending-computed overlap — dropped |
| Inverted `key → Set<Subscriber>` index | Not attempted in final tip (gzip + retrack complexity) |

Size-golf: **3 attempts** (cap). Final tip holds `{ store }` at **0 B Δ**.

### Measurements

- **Checks:** `pnpm test:fast:quiet` **1343 passed**, 5 skipped; `type-check`, `lint`, `build`, `size` all green.
- **Exact `pnpm exec size-limit --json` gzipped bytes** (`main` @ `98cac592` vs prototype):

| Entry | Before (`main`) | After (prototype) | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | **4,691 B** | **4,691 B** | **0 B** |
| `full main` | **6,443 B** | **6,453 B** | **+10 B** |
| `jods/batch` | **1,499 B** | **1,499 B** | **0 B** |
| `jods/element` | **1,964 B** | **1,964 B** | **0 B** |
| `jods/react` | **9,206 B** | **9,212 B** | **+6 B** |
| `jods/preact` | **9,170 B** | **9,175 B** | **+5 B** |

- **Exact `pnpm bench:runtime` median ops/sec** (3 runs each; higher is better):

| Row | jods before | jods after | jods Δ% | Valtio (after med.) | jods/Valtio |
| --- | ---: | ---: | ---: | ---: | ---: |
| store creation | 177,234 | 180,822 | **+2.0%** | 3,021 | **59.9×** (jods ahead) |
| shallow write + sync notify | 613,777 | 681,093 | **+11.0%** | 2,299,364 | **0.30×** |
| deep nested write | 327,087 | 352,287 | **+7.7%** | 1,217,748 | **0.29×** |
| batch 1000 writes | 2,028 | 2,313 | **+14.1%** | 3,073 | **0.75×** |
| json() / snapshot | 675,342 | 706,957 | **+4.7%** | 226,350 | **3.12×** (jods ahead) |
| computed (1 sub) | 375,967 | 385,472 | **+2.5%** | — | — |
| computed (0 sub) | 834,637 | 908,568 | **+8.9%** | — | — |
| fan-out (100 subs) | 527,162 | 432,330 | **−18.0%** | 272,627 | **1.59×** (jods ahead; noisy) |

### Verdict

- **Did not close/beat Valtio** on shallow or deep writes (still ~3.4–3.5× behind on this host).
- **Did** get measurable jods-side gains on shallow (+11%), deep (+8%), batch (+14%), computed-no-sub (+9%) at **0 B** `{ store }`.
- Fan-out median moved down but variance is huge across 3-run samples (before and after); jods still beats Valtio fan-out. Treat as noise until a longer bench series.
- Ready to **comment on #177 / #68** with these numbers; **not** ready as a merge candidate for “beat Valtio” — next levers are Clay’s #177 ideas (version counters / linked subscriber nodes / write buffer) which likely need a dedicated size budget or stay research-only.

### Open questions for Clay

1. Is **+11% / +8%** shallow/deep at **0 B** worth a focused PR, or only interesting as a #177 breadcrumb?
2. Should the next dream spend bytes on a **subscriber version wave** (replace per-notify `Set`) even if `{ store }` grows ~50–100 B?
3. Fan-out: longer N-run series before claiming regression, or profile `retrack` / `globals` churn next?
4. Write-buffer / lazy reconciliation (#177 comment): still unexplored here — want that as tomorrow’s dream?

---

## 2026-12-20 - Native JavaScript Getters (and Setters) in `store({ ... })`

- **Direction:** First-class native JS getters (and optional setters) inside `store({ ... })` without importing `computed()` into core - keep `{ store }` tree-shakeable and tiny.
- **Scratch branch:** `cursor/dream-native-getters` (commit `e69fb7a900c0aad4abd64e21e559689060a9bf15`, off `main` @ `9411932996abf6a957d51ddf0ba55e0d6ee3a276`).
- **GitHub issue:** (pending)
- **Why:**
  - On `main`, getter wiring is half-done and silently broken: `initializeStateAndSignals` detects `descriptor?.get` and adds the key to `ck`, and `serializable.ts` intentionally skips getters - but `createStore` does `const proxyTarget = { ...initialState }`, which eagerly invokes each getter once with `this = initialState` and flattens it into a stale data property.
  - Result: `user.fullName` never updates after `user.first` changes; snapshot `subscribe` / `onUpdate` see `undefined`; `getOwnPropertyDescriptor` exposes the `undefined` signal instead of an accessor.
  - Fix: preserve own descriptors with `Object.defineProperties({}, Object.getOwnPropertyDescriptors(initialState))`, evaluate via `desc.get.call(inst)` (so `this` is the store proxy), optional `desc.set.call(inst, raw)`, and refresh `ck` keys through the live proxy in `snapshotForSubscriber` so COW prev snaps stay fresh. No `computed()` import in `src/core/store/*`.
- **Measurements:**
  - **Checks:** `pnpm test:fast:quiet` **1091 passed**, 5 skipped (96 files passed / 1 skipped) - includes **16** new native-getter tests; `type-check`, `lint`, `build`, `size` all green.
  - **Exact `pnpm exec size-limit --json` gzipped bytes** (`main` @ `94119329` vs prototype):

| Entry | Before (`main`) | After (prototype) | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | **4,598 B** | **4,669 B** | **+71 B** |
| `full main` | **6,153 B** | **6,221 B** | **+68 B** |
| `jods/batch` | **1,498 B** | **1,498 B** | **0 B** |
| `jods/element` | **1,600 B** | **1,600 B** | **0 B** |
| `jods/react` | **8,117 B** | **8,193 B** | **+76 B** |
| `jods/preact` | **8,074 B** | **8,149 B** | **+75 B** |
| `jods/react-router` | **11,362 B** | **11,437 B** | **+75 B** |

  - `{ store }` still under the **5 kB** CI limit (headroom ~331 B). Three size-golf passes: +124 → +90 → +81 → **+71 B**.
- **Caveats / learnings:**
  - **`json()` cache vs cross-store getters:** `json(store)` caches by `STORE_GEN`. A native getter that reads another store re-evaluates on live reads / subscribe, but a cached `json()` snap can stay stale until this store's gen bumps. `computed()` avoids that via `markDirty` on foreign signals; native getters do not.
  - **`getState()` asymmetry:** native getters are evaluated in `getState()`; `computed()` keys stay raw wrappers (existing behavior). Document if this ships.
  - **`jods/persist` / `jods/sync` / `jods/history`:** not specially wired. Persist/sync will see evaluated getter values in snapshots and may try to restore them as data props (same class of issue as persisting `computed()` results). History records underlying writes; getter keys themselves are not writable via `setState`.
  - **GOPD `inst` placeholder:** `createProxyHandler` seeds `inst: context.inst || {}` before the proxy exists; get/set refresh `inst` to `receiver`, but GOPD can run first. Fix: wrap accessors with `context.sc.proxy`.
  - **TypeScript:** object-literal getters infer as their return type (nice DX vs `ComputedValue<T>`). No new public types.
  - **Nested object getters** (non-top-level) are unchanged - still raw JS accessors on nested plain objects; batch prev-copy still avoids invoking them.
- **Open taste questions for Clay:**
  1. **Ship native getters as the 95% DX, keep `computed()` for memo / writable computed / cross-store dirty?** Or eventually teach agents to prefer one?
  2. **Should `getState()` stay evaluated for getters** (current prototype) or return something raw/accessor-like for symmetry with `computed()`?
  3. **Cross-store `json()` staleness:** acceptable caveat, or should `json()` always re-eval `ck` keys even on cache hit (+bytes)?
  4. **Persist/sync policy:** skip getter keys on write (like `setState`), or persist evaluated values and drop accessors on hydrate?
  5. **Is +71 B gzip on `{ store }` worth it** at 4,669 / 5,000, or should getters stay a documented footgun / docs-only pattern until a size win elsewhere?

---

## 2026-12-18 — Automatic Fine-Grained Read Tracking + `useSyncExternalStore` for `useJods` (`jods/react`)

- **Direction:** React integration efficiency, concurrency safety, and AI-agent ergonomics (without touching `{ store }` core or changing the public API).
- **Scratch branch:** `cursor/dream-fine-grained-react` (commit `c02340c3ee0e5869188ee03b2b9c60084e18a00d`, off `main` @ `08e30b4`).
- **GitHub issue:** #132 (https://github.com/clamstew/jods/issues/132)
- **Why:**
  - On `main`, `useJods(store)` registers a global whole-store subscriber via `useState` + `useEffect`. Every component calling `useJods(store)` re-renders on every mutation to any key in the store, can miss mutations between render and effect mount, can tear in React 18/19 concurrent mode, and has no `getServerSnapshot`.
  - Automatic read-tracking Proxy during render + `useSyncExternalStore` gives Valtio-style zero-selector fine-grained rendering with zero external dependencies (`proxy-compare` not needed), zero selector boilerplate/footguns for AI agents, and 0 B added to core.
- **Measurements:**
  - **Render count (50 sibling components subscribed to 1 store, 100 updates to 1 key):**
    - Before (`main`): **5,000** total sibling renders (100 per untouched sibling).
    - After (`cursor/dream-fine-grained-react`): **100** total sibling renders (**0** per untouched sibling) — **~50× fewer renders**.
  - **Bundle size (`pnpm size`, gzip):**
    - `{ store }`: 3,979 → 3,979 B (**0 B Δ**)
    - `full main`: 5,337 → 5,337 B (**0 B Δ**)
    - `jods/react`: 7,313 → 8,020 B (**+707 B**, limit 12 kB)
    - `jods/preact`: 7,271 → 7,271 B (0 B Δ)
  - **Checks:** `pnpm test:fast:quiet` 478 passed (5 skipped), 11/11 new fine-grained tests passed, `type-check`, `lint`, `build`, `size` all green.
- **Caveats / learnings:**
  - **In-place nested writes:** jods mutates nested objects in place (no parent cloning), so `Object.is(prevChild, nextChild)` cannot short-circuit nested subtree checks. The prototype caches leaf values at render time and walks tracked nested paths on notify.
  - **Whole-object handoff:** reading `state.user` without reading its nested fields on the proxy won't track in-place mutations to `user.name` (same class of caveat as Valtio).
  - **Zero-read fallback:** if nothing is read during render, falls back to re-rendering on any store change so updates are never missed.
  - **Dead code spotted:** `(store as any)._reactContext = true` in `useJods.ts` is unused in core (still present in Remix integration).
  - **Follow-up:** `tracking.ts` could be shared with `jods/preact` (`useJodsPreact.ts`), and `tracking.ts` itself may be trimmable below +707 B gzip.

---

## Web Component API Dreams

### 2026-12-29 - Plain class fields (`open = false`) as reactive state, backed by one store

- **Direction:** Lit / Stencil / Svelte 5-trained agents write per-instance UI state as a class field and set it (`open = false`, `this.open = !this.open`). On `main` that silently does nothing; the only right way is the `state = store({...})` recipe in `web-components-reference.md`. Prototype: on first connect, move an element's own plain fields into one jods store and leave same-named getters/setters.
- **Tested version:** `jods@6.1.0`, `main` @ `2591d401a`.
- **Scratch branch:** `cursor/dream-wc-own-fields` (local commit `3d13a6ab2` in `/workspace/dream-wc-fields`, patch in `/workspace/dream-wc-fields-patch/`; **no PR**).
- **GitHub issue:** #660 (https://github.com/clamstew/jods/issues/660)
- **Related:** #447 (rules agents must know), #371, #457, #133, #486.

#### Ecosystem comparison (per-instance state)

| Library | How own state is declared | Agent DX |
| --- | --- | --- |
| Lit | `@state() open = false` or `static properties = { open: { state: true } }` | Decorator or config needed; plain field silently not reactive (same trap) |
| Stencil | `@State() open = false` | Decorator; agents know it well |
| FAST | `@observable open = false` | Decorator |
| Svelte 5 | `open = $state(false)` in classes | Compiler rune |
| Vanilla CE | field + manual `this.render()` call | Easy to forget the call |
| jods `main` | `state = store({ open: false })` (recipe) | Plain JS, but one more rule; plain field silently inert |
| jods prototype | `open = false` | Plain JS, nothing to import; nested mutation and fine-grained tracking come free |

#### Measurements (`build:js` + `size-limit --json`; 3 size attempts, then stopped)

| Entry | main | prototype | Limit |
| --- | --- | --- | --- |
| page (store + element + html) | 7,226 B | 7,334 B (+108 B) | 7.95 kB |
| `{ store }` | 2,944 B | 2,944 B | 2.95 kB |
| element entry alone | 2,565 B | 4,692 B (+2,127 B, fails) | 2.70 kB |

Attempts: (1) `store` from core: page +90 B but naive filter wrapped `stores` arrays and linkedom's own DOM props; (2) `createStore` from engine: page +89 B, same bugs; (3) skip `_`, `store`/`stores`, functions and non-plain objects (`isPlain`): page +108 B, final.

#### Verified / not checked

- **Verified:** 7 new tests in `src/__tests__/element/own-fields.test.ts` (4 fail on `main`, 7 pass on prototype): toggle, nested push/edit, unread field write does not render, functions/`_`/`#`/store/DOM-node fields untouched, `state = store()` recipe, `static props` coexist, reconnect.
- **Regressions:** 3 existing tests keep a render counter in a class field and do `this.renders++` inside `render()`, which now renders once more. Main trade-off (behavior change, likely 7.0 or opt-in).
- **Dead end:** filtering with `.subscribe` only. Missed `stores = [a, b]` arrays (wrapped in a proxy, broke subscribe-error tests) and linkedom's own enumerable `ownerDocument` / `parentNode`.
- **Not checked:** real browsers, `next`, TS `declare` fields, `useDefineForClassFields: false`, SSR / `static hydrate`, full suite outside element + html. One dist-sharing test failed in both baseline and prototype runs (dist built from prototype); not investigated.

#### Open question for Clay

- Should `open = false` class fields be reactive in `JodsElement` (A: +108 B on a page, element-only budget redefined, `_`/`#` escape hatch, behavior change for fields written in `render()`), or keep `state = store({...})` plus a 0 B dev-only hint (B), or docs only (C)?

### 2026-12-28 - Plain-object `class` and `style` bindings in `jods/html` (vs dev-only hint)

- **Direction:** Eliminate the silent `[object Object]` / comma-joined footgun when developers or AI agents pass plain JS objects or arrays to `class=` or `style=` in `jods/html` (`AGENTS.d.ts` currently has to warn agents: "An attribute is text, `style="width: ${n}px"` too, no object").
- **Tested version:** `jods@5.2.1`, `main` @ `9cbcb5c704df0c1bddf6b89c0399ec1ad8fa83b5`.
- **Scratch branch:** `cursor/dream-wc-class-style` (local commit `3b2d8129b` in `/workspace/dream-wc`, patch saved as `0001-dream-html-prototype-plain-object-class-and-style-bi.patch`; not pushed because box has no git push credentials and `cursor-github` has no file-commit endpoint; **no PR**).
- **GitHub issue:** #627 (https://github.com/clamstew/jods/issues/627)
- **Related:** #173 (`jods/html` caveats), #553 (5.x ergonomics audit), #486 (agent guide testing).

#### Ecosystem comparison

| Framework | `class` / `style` ergonomics | Dev / agent DX |
| --- | --- | --- |
| Lit | Separate `classMap({...})` and `styleMap({...})` directive imports | Agents forget imports or pass raw objects -> `[object Object]` |
| Stencil (JSX) | Built-in `class={{ ... }}` and `style={{ ... }}` | Plain objects just work |
| FAST | String interpolation only | Trailing spaces and noisy ternaries for 3+ classes |
| Vue | Built-in `:class` (object/array) and `:style` (object) | Widely praised; agents write it instinctively |
| Solid | Separate `classList={{ ... }}` prop + `style={{ ... }}` | Agents confuse `class` vs `classList` |
| Vanilla CE | Imperative `classList.toggle` + `style.setProperty` | Verbose; easy to forget clearing removed style keys |

#### Measurements (`jods@5.2.1` @ `9cbcb5c70`, `pnpm run build` + `size-limit --json`)

| Variant | `jods/html` | `jods/html/hydrate` | Page (`store` + `element` + `html`) | `{ store }` / `element` |
| --- | --- | --- | --- | --- |
| Baseline (`main` @ `9cbcb5c70`) | 3.65 kB (3,647 B; limit 3.70 kB) | 4.49 kB (4,489 B; limit 4.50 kB) | 8.39 kB (8,393 B; limit 8.45 kB) | 3.44 kB / 3.11 kB |
| Option A: `class` object/array only | 3.74 kB (+93 B) | 4.58 kB (+95 B) | 8.49 kB (+95 B) | +0 B / +0 B |
| Option B: `style` object only | 3.82 kB (+176 B) | 4.66 kB (+175 B) | 8.57 kB (+174 B) | +0 B / +0 B |
| Option C: both `class` + `style` | 3.91 kB (+261 B) | 4.75 kB (+259 B) | 8.65 kB (+261 B) | +0 B / +0 B |
| Option D: dev-only hint in `src/element/hints.ts` | 3.65 kB (+0 B prod) | 4.49 kB (+0 B prod) | 8.39 kB (+0 B prod) | +0 B / +0 B |

#### Notes and dead ends

- **Verified (Option C):** 24 files / 263 tests passed in `vitest` (`src/__tests__/html/`), including 8 new tests in `src/__tests__/html/class-style.test.ts` covering plain-object and nested-array `class`, camelCase / kebab-case / `--custom-props` / numeric `style`, removal of deleted or null/false keys, switching between string and object, and live mutated `store()` proxies passed directly to `class=` and `style=` inside `JodsElement` (via a `WeakMap` snapshot per element).
- **Dead end (regex camelCase-to-kebab):** Converting camelCase keys via `k.replace(/[A-Z]/g, "-$&").toLowerCase()` + `setProperty` cost +35 B MORE (+296 B total vs +261 B) and hit a jsdom `cssstyle` quirk on `background-color`. Branching on `k.includes("-")` (`setProperty`/`removeProperty` for kebab and `--*`, direct `el.style[k]` for camelCase) was both smaller and cleaner.
- **Dead end (tree-shakeable `classes()` / `styles()` helpers):** 0 B when unused, but repeats Lit's `classMap`/`styleMap` ergonomics trap where agents forget the import.
- **Not checked:** real browser / Playwright run, SSR hydration with object `class`/`style` in `jods/html/hydrate`, `jods/h` parity, `next` branch sizing, and Option D dev-only hint implementation.

#### Open question for Clay

- For `jods/html`, should `class=` and `style=` stay string-only in production with a 0 B dev-only hint in `src/element/hints.ts` (Option D), or is it worth raising the `jods/html` / `html/hydrate` size-limit caps to accept plain JS objects natively (+93 B `class` only, +176 B `style` only, or +261 B both)?


### 2026-12-27 — Light DOM authored children / slots without Shadow DOM

- **Direction:** Make the docs claim “Existing children / slots | easy” in Light DOM true. Today a default (non-`static shadow`) `JodsElement` that returns `html\`...\`` or `Node`/`Node[]` from `render()` runs `replaceChildren` on `this.root === this`, so authored children are destroyed. Agents trained on Lit write `<slot></slot>` in Light DOM templates; native `<slot>` is inert outside a ShadowRoot.
- **Tested version:** `jods@5.2.0`, `main` @ `496c92c46`. Also verified wipe on 6.0 `next` @ `48bfb0a41` (`package.json` still says `5.1.0`; paint path still `replaceChildren`, no capture).
- **Scratch branch:** `cursor/dream-wc-light-slots` (commit `4e5ae4b11`, off `main`, **no PR**).
- **GitHub issue:** #613 (https://github.com/clamstew/jods/issues/613)
- **Related:** #603 (child `onconnect` reads counted for parent — still applies when authored CE children are moved during paint), #371 (short `define`), #457 (one import), #553 (5.x review / WC surface), #189 (closed styling research; Light DOM default), #579 (ancestor / context — uses Shadow `<slot>`, not Light DOM projection).

#### Hunch verdict: **real** on `main` and `next`

| Branch | Commit | Behavior |
| --- | --- | --- |
| `main` 5.2.0 | `496c92c46` | Authored `<p>` wiped on first `html` / Node paint (existing `static-hydrate` default test + new dream tests). |
| `next` (6.0 line) | `48bfb0a41` | Same wipe; no `_cnt` / `content` / `slotFill`. jsdom check passed. |

`static hydrate` adopt / skip-first-paint leaves authored/SSR nodes; Shadow DOM paints to `shadowRoot` and keeps host Light children for native `<slot>`. No public capture API exists today — only the imperative “`render()` returns `undefined` and patch in place” recipe.

#### Ecosystem comparison

| Approach | How authored children survive | Dev / agent DX | Cost |
| --- | --- | --- | --- |
| Vanilla CE | Snapshot `childNodes` in `connectedCallback` / before wipe | Fragile timing; agents often read empty `children` | 0 B |
| Lit `createRenderRoot()=this` | Not supported; `<slot>` inert; community snapshot hacks | Agents copy Shadow slot examples → silent fail | Lit ~5 kB+ |
| Stencil `shadow:false` | Slot polyfill **moves** light children into `<slot>` | Best agent match (same markup) | Heavy runtime / patches |
| FAST `shadowOptions: null` | No composition | Same Lit footgun | — |
| Svelte CE `shadow:"none"` | Slots unsupported | Agents keep `<slot />` → break | — |
| Enhance | SSR + client relocate into `<slot>` | Good for SSR HTML | ~1.9 kB client helper |
| Declarative Shadow DOM | Real native slots (still Shadow) | Familiar slot markup; hydration pitfalls | 0 lib B |
| **Jods Shape A (docs recipe)** | `kids = Array.from(this.childNodes)` in `build()`, `${kids}` in `html` | Explicit; agents won’t invent it | **0 B** |
| **Jods Shape B (`this.content`)** | Auto-capture once before Light DOM paint | Plain `${this.content}` | **~+50–55 B** alone |
| **Jods Shape C (`<slot>` fill)** | After paint, move captured nodes into `<slot>` / `name` | Agents write Lit-like markup | **~+100 B** on top of B |

Native `<slot>` in Light DOM does **nothing** (DOM “find slottables” empty when root is not a ShadowRoot).

#### Prototypes on `cursor/dream-wc-light-slots` @ `4e5ae4b11`

- **Shape A:** test-only recipe (`this.kids = Array.from(this.childNodes)` in `build()`).
- **Shape B:** `this._cnt` snapshot on first Light DOM connect (skip `static shadow`, skip hydrate-adopt); `get content()`.
- **Shape C:** `slotFill(root, kids)` after `html` / Node mount — default + named `slot=` / `<slot name>`.
- **Judged not worth it:** `this.content.header` named object groups — prefer Shape C named slots or real Shadow DOM.
- **Property name lean:** `content` (not `children`/`childNodes`; not `kids`; `slotted` is Lit-flavored).

#### Measurements (3 size-golf attempts; `.size-limit.json` untouched)

- `pnpm test:fast:quiet`: **2,931 passed**, 9 skipped (204 files; **+14** in `light-slots.test.ts`). `type-check`, `lint`, `build` pass.
- Exact `pnpm exec size-limit --json` gzip (B+C tip after golf):

| Entry | Before (`main`) | After (B+C) | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | **3,437 B** | **3,437 B** | **0 B** |
| `full main` | **5,100 B** | **5,100 B** | **0 B** |
| page `{ store }`+`{ JodsElement }`+`{ html }` | **8,415 B** | **8,567 B** | **+152 B** |
| `jods/element` `import *` | **3,130 B** | **3,287 B** | **+157 B** (over 3.15 kB cap) |
| `jods/html` | **3,647 B** | **3,647 B** | **0 B** |

- esbuild named-import cross-check: `{ JodsElement }` **3,044 → 3,205 B (+161)**; B-only strip of `slotFill` ≈ **+53 B** on `{ JodsElement }` / **+51 B** on `import *` → Shape C ≈ **+100–110 B** of the total.

#### Caveats

- Light DOM “slots” **move** nodes (disconnect/reconnect for authored custom elements), unlike Shadow projection. Same class as Stencil `shadow:false` / Enhance.
- Capture is once on first connect — children appended later are not in `content` (no `MutationObserver`).
- `#603` parent over-tracking still happens when authored CE children connect inside the parent’s `watch()` during paint; not made architecturally worse than template-created children.
- Hydrate adopt / Shadow paths intentionally skip capture.
- Empty/unused capture still detaches authored nodes from the tree if `render()` neither interpolates `content` nor has `<slot>` (same visual wipe as today; nodes retained on `this.content`).

#### Open questions for Clay

1. **Ship what?** Docs-only Shape A (fix the table + recipe), Shape B only (`this.content`, ~+50 B, still slightly over today’s element headroom), or B+C (+157 B, agent-friendly `<slot>`)?
2. **Property name:** `content` (prototype) vs `slotted` vs `kids`?
3. **Where for Shape C if not always-on?** Keep in `jods/element`, move to tree-shakeable subpath, or docs-only given move-vs-project semantics?

#### Web Component Dream Backlog update

- ~~**Light DOM authored children / slots without Shadow DOM**~~ **Done 2026-12-27** — prototype on `cursor/dream-wc-light-slots` (`4e5ae4b11`); see entry above / #613.

### 2026-12-26 — Scoped Subtree Store Sharing for Multi-Instance Web Components (ancestor vs provide/consume)

- **Direction:** Close the remaining multi-instance Shadow DOM gap for reusable component trees (`<x-tabs>` / `<x-tab>`, `<data-table>`, accordion groups): descendants need a stable ancestor `store()` across Light DOM, `<slot>`, and nested Shadow roots — without a React/Lit-style provider–consumer pub/sub layer.
- **Tested version:** `jods@5.0.3`, `main` @ `95ee241f`.
- **Scratch branch:** `cursor/dream-wc-context` (commit `b7184c22a673865eb0f4448ed9e454c3c305431f`, off `main`, no PR).
- **GitHub issue:** #579 (https://github.com/clamstew/jods/issues/579)
- **Related:** #553 (`jods/html` / element surface), #371 (WC context / composition), #189 (multi-instance / Shadow DOM ergonomics).

#### Why Jods has an unfair advantage

React Context and Lit `@lit/context` must own a full pub/sub stack (`ContextProvider` / `ContextConsumer`, `subscribe: true`, value replacement) because context values are immutable snapshots. A jods `store()` is already a **reactive plain-object proxy whose identity never changes**, and `JodsElement` already **auto-tracks every store key read in `render()`**. Descendants only need to **locate the ancestor store reference once** — zero extra subscriptions, zero provider/consumer classes, fine-grained per-key re-renders for free.

#### Ecosystem comparison

| Approach | Crosses Shadow DOM | Parent ceremony | TS inference | Bundle cost | AI-agent friction |
| --- | --- | --- | --- | --- | --- |
| Vanilla `this.closest("x-tabs")` | No (stops at `ShadowRoot`) | None | Manual cast | 0 B | Medium — silent `null` in Shadow DOM |
| Lit `@lit/context` | Yes (W3C `context-request`) | `createContext` + `ContextProvider` | Via `Context` token | ~1.5–2 kB | High — decorators/controllers + `ContextRoot` timing |
| FAST DI | Yes | `Context.create` + `@inject` | Via token | Heavy | High — framework-specific DI |
| **Jods Shape A (`provide` / `consume`)** | **Yes (W3C `context-request`)** | `provide(this, key, store)` | Needs `consume<T>` | **275 B** (0 B unused) | Low — 2 plain functions |
| **Jods Shape B (`ancestor`)** | **Yes (`parentNode \|\| host`)** | **None** | **Automatic from class** | **179 B** (0 B unused) | **Lowest** — just like `closest()` |

#### Measurements (`cursor/dream-wc-context` @ `b7184c22`)

- `pnpm test:fast:quiet`: **2,796 passed**, 9 skipped (196 files, **+15** tests in `src/__tests__/element/context.test.ts` — Light DOM, Shadow DOM, nested Shadow, slotted children, two-instance auto-track isolation, W3C interop, `{ signal: this.signal }` cleanup); `type-check`, `lint`, `build` pass.
- Exact `size-limit` / incremental gzip (3 golf passes; `.size-limit.json` untouched):
  - page `{ store }` + `{ JodsElement }` + `{ html }`: **8,547 → 8,547 B (0 B Δ)**
  - `{ JodsElement }` alone: **2,984 → 2,980 B (0 B Δ**, tree-shakes cleanly)
  - `{ provide, consume }` (Shape A): **275 B**
  - `{ ancestor }` (Shape B): **179 B**
  - `jods/element` `import *`: **3,047 → 3,274 B (+227 B)** — over the 3.1 kB `import *` cap when both shapes are re-exported

#### Caveats & open questions for Clay

1. **Docs recipe vs shipping?** Multi-instance Shadow widgets hit this immediately; Light-DOM-only apps can keep `this.closest(...)?.tabs`.
2. **Shape B (`ancestor`, 179 B) vs Shape A (`provide`/`consume`, 275 B) vs both / neither?** B = zero parent ceremony + auto TS; A = decoupled keys + Lit/W3C interop.
3. **Where?** Re-export from `jods/element` (0 B when unused, but `import *` over 3.1 kB) vs a subpath like `jods/element/context`.
4. **`stopPropagation` vs `stopImmediatePropagation`?** Prototype used the shorter name; W3C CG (2025-05) prefers immediate — same-host duplicate providers can both fire today.
5. **Upgrade / connect order:** `provide` in `onconnect` is safe when the host is inserted with children already attached (parent-first); providing only in `build()` or after a microtask can miss the first child paint. No Lit-style `ContextRoot` upgrade queue (kept out for size).

#### Decision (2026-12-26)

Clay approved Shape B: ship `ancestor` built into `jods/element`. Shape A (`provide` / `consume`) stays a separate optional `jods/context` draft PR. For Shape A, keep the `stopImmediatePropagation` trade-off documented (W3C CG prefers immediate; the prototype used `stopPropagation`). Size-golf for the `ancestor` PR is capped at 3 attempts; do not raise `.size-limit.json`. Implementation PR: #586 (draft while `jods/element` `import *` is 3,112 B, 12 B over the 3.10 kB target).

#### Other WC candidates evaluated today (kept out of core)

- **Form-Associated Custom Elements / `this.internals`:** still a ~10-line recipe in `web-components-reference.md` under the 95% rule — not the common case for `jods/element`.
- **`async render()` silent-nothing footgun:** worth a 1-line dev-only check in `src/element/hints.ts` (0 B prod); already noted in #553 — not part of this prototype.

### 2026-12-21 — Connect-Scoped `this.signal` (`AbortSignal`) on `JodsElement` + Remaining Surface Audit

- **Direction:** Audit the remaining post-auto-tracking `JodsElement` ergonomics surface (lifecycle cleanup, attribute reflection, Shadow DOM events, form-associated custom elements) and prototype the highest-leverage 95%-case win: a lazy, connect-scoped `AbortSignal` (`get signal(): AbortSignal`) that auto-aborts on disconnect and refreshes on reconnect, with **0 B added to `{ store }` core**.
- **Scratch branch:** `cursor/dream-wc-lifecycle-signal` (commit `fd757de44d9e83f7e813213ecfe836184cbf4f8d`, off `main`, no PR).
- **GitHub issue:** #270 (https://github.com/clamstew/jods/issues/270)
- **Related:** #84 (WC target API), #180 (Jods idioms audit), #214 (auto-tracked stores, shipped).

#### Ecosystem comparison (lifecycle cleanup & side effects)

| Library | External listeners & async cleanup | Bundle / API overhead | AI-agent footguns |
| --- | --- | --- | --- |
| Vanilla Custom Elements | Manual `AbortController` in `connectedCallback` + `disconnectedCallback` | 0 B | High — forgotten teardown or `build()`-scoped controller breaks on reconnect |
| Lit | `ReactiveController` class (`hostConnected` / `hostDisconnected`) | Controller class ceremony | Medium — custom abstraction, no built-in `AbortSignal` |
| Stencil | `@Listen('keydown', { target: 'window' })` | Compiler decorator; doesn't cover `fetch()` | Medium — decorator magic + separate async teardown |
| FAST | Manual `connectedCallback` / `disconnectedCallback` | Manual | High |
| **`jods/element` + `this.signal` (prototype)** | **`const { signal } = this` (auto-aborted on disconnect, fresh on reconnect)** | **+72–81 B gzip on `jods/element` (0 B on `{ store }`)** | **Lowest** — standard Web Platform `AbortSignal`, zero teardown boilerplate |

#### Measurements (`cursor/dream-wc-lifecycle-signal`)

- `pnpm test:fast:quiet`: **112 files, 1,353 tests passed**, 5 skipped (includes new `src/__tests__/element/signal.test.ts`); `type-check`, `lint`, `build` all pass.
- Exact `pnpm exec size-limit --json` gzipped bytes (3 golf passes bottomed out at ~2,036 B / +72 B; spec-accurate form kept at +81 B; `.size-limit.json` untouched):
  - `{ store }`: 4,691 → **4,691 B (0 B Δ)**
  - `full main`: 6,443 → **6,443 B (0 B Δ)**
  - `jods/element`: 1,964 → **2,045 B (+81 B)** (over current 2,000 B cap by 45 B — element only had 36 B headroom left)
  - All other entries: **0 B Δ**
- Dev warning for disconnected / `build()` reads is present in `element.dev.js` and stripped from production `element.js` (**0 B**).

#### Other Web Component API candidates evaluated (kept as recipes / dead ends for `jods/element`)

- **Reflected attributes (`static reflect` / `reflect(false)`):** Lit `@property({ reflect: true })`, Stencil `@Prop({ reflect: true })`, FAST `@attr`. Useful for CSS attribute selectors like `my-dialog[open]`, but either adds a second static field or breaks the plain-object beauty of `static props = { open: false }` plus adds attribute-mutation re-entrancy guards. **Verdict:** keep as a 3-line getter/setter recipe in `web-components.md`.
- **`this.emit(name, detail, init?)` (Shadow-DOM-safe `CustomEvent`):** Stencil `@Event()`, FAST `this.$emit()`. Helps avoid forgetting `{ bubbles: true, composed: true }` in Shadow DOM widgets (~60 B), but in Jods's store-first architecture shared state mutates stores directly, and `emit` is a framework-specific name rather than a Web Platform primitive. **Verdict:** not worth the base-class surface area right now; keep `dispatchEvent(new CustomEvent(...))` as standard JS.
- **Form-Associated Custom Elements (`static formAssociated = true` / `ElementInternals`):** High vanilla boilerplate (`attachInternals`, `setFormValue`, `setValidity`, 4 form callbacks), but only needed by custom form inputs (~5–10% of components), not the 95% case. **Verdict:** keep as docs recipe (or a separate tree-shakeable subpath if demand arises), never in `jods/element`.

#### Taste questions for Clay

1. Is `this.signal` worth bumping `jods/element`'s cap from `2 kB` to `2.1 kB` (+72–81 B, 0 B on `{ store }`), or should `AbortController` stay a docs recipe to hold the 2.0 kB line?
2. If shipped, do you prefer `this.signal` (matches `Request.signal`, `NavigateEvent.signal`, `AbortController.signal` and enables `const { signal } = this`) or `this.abortSignal`?

### 2026-12-20 — Zero-Config Automatic Store Tracking for `JodsElement`

- **Direction:** Eliminate the #1 remaining ceremony & silent-bug trap in `jods/element` — manually declaring `store = ...` / `stores = [...]` — by automatically tracking any jods `store()` or standalone `computed()` read during `render()` with **0 B added to `{ store }` core**.
- **Scratch branch:** `cursor/dream-wc-auto-track` (commit `bd3301500810fee3433d9fe7a03feff47c1567e6`, off `main` @ `8507da28e5eb6f0f69acf9a7c708d47128a21dce`, no PR).
- **GitHub issue:** #214 (https://github.com/clamstew/jods/issues/214)
- **Related:** #84 (WC target API), #119 (`jods/html`), #132 (React auto-tracking), #133 (`static props`), #180 (Jods idioms audit).

#### Ecosystem comparison (reactivity declaration)

| Library | Store/signal declaration in component | Prop-passed reactive objects | Bundle cost | AI-agent footguns |
| --- | --- | --- | --- | --- |
| Vanilla Custom Elements | Manual `subscribe()` + `disconnectedCallback()` | Manual | 0 B | High — leaks & stale UI |
| Lit + `@lit-labs/signals` | Auto-tracked via `SignalWatcher` mixin | Auto-tracked | ~5 kB+ runtime | Medium — mixin + signal wrapper API |
| FAST (`Observable`) | Auto-tracked inside bindings | Auto-tracked | Larger runtime | Medium — decorator/observable ceremony |
| `jods/element` (today on `main`) | Manual `store = s` / `stores = [a, b]` | Does NOT auto-subscribe when passed via `static props` | **1,600 B** gzip | Medium — forgetting a store in `stores = [...]` causes silent stale UI |
| **`jods/element` + auto-track (prototype)** | **Zero declaration** — just read `counter.count` in `render()` | **Auto-subscribes & swaps cleanly** | **1,705 B** (+105 B) | **Lowest** — "JavaScript works like JavaScript" |

#### Measurements (`cursor/dream-wc-auto-track`)

- `pnpm test:fast:quiet`: **1101 passed**, 5 skipped (includes new `src/__tests__/element/auto-track.test.ts`); `type-check`, `lint`, `build` all pass.
- Exact `pnpm exec size-limit --json` gzipped bytes (after 3 size-golf attempts):
  - `{ store }`: 4,598 → **4,598 B (0 B Δ)**
  - `full main`: 6,486 → **6,486 B (0 B Δ)**
  - `jods/element`: 1,600 → **1,705 B (+105 B)** (+105 B over current 1.6 kB cap; `.size-limit.json` untouched)
  - `jods/h` (401 B), `jods/html` (2,931 B), `jods/list` (522 B), `jods/batch` (1,498 B): all **0 B Δ**

#### Verified capabilities & honest caveats

- **Works:** single & multi-store reads without `store`/`stores`; nested writes, array `push`/`splice`, `delete`; store & standalone `computed()`; conditional branch unsubscribing; stores passed via `static props` + dynamic swap; disconnect/reconnect cleanup; `jods/html`; mixing custom `JodsStoreLike` with undeclared jods reads; explicit `store = a` + undeclared `b`.
- **Caveats:** (1) reading a missing/unset key on an undeclared store doesn't allocate a signal yet so later assignment won't auto-repaint; (2) `json(store)` / `getState()` on undeclared stores don't auto-subscribe (explicit `store = s` still covers both); (3) render throwing before any read leaves nothing tracked until `update()` / attr change; (4) +105 B over the 1.6 kB `jods/element` cap.

#### Taste questions for Clay

1. Is **+105 B gzip** on `jods/element` (`1,600 -> 1,705 B`, cap `1.6 -> 1.75 kB`) worth eliminating `store = ...` / `stores = [...]` for the 95% case?
2. If shipped, should `docs/docs/guides/web-components.md` lead with zero-config `JodsElement`?
3. Are the missing-key and `json()`/`getState()` caveats acceptable for undeclared stores?

### 2026-12-18 — Plain-Object `static props` for `JodsElement` + Ecosystem Comparison

- **Direction:** Close the biggest 95%-case gap in `jods/element` — reactive host props/attributes — without decorators, without a `{ type: Number }` schema DSL, and without importing core (keep the entry well under 1 kB gzipped).
- **Scratch branch:** `cursor/dream-wc-reactive-props` (commit `1c6bbff27331151e849e2d14c009b6e2f4e42031`, off `main` @ `08e30b4`).
- **GitHub issue:** #133 (https://github.com/clamstew/jods/issues/133)
- **Related:** #84 (WC target API shape), #119 (`jods/html`), PR #108 (single initial paint / auto-tracked stores — still open).

#### Ecosystem comparison (taste + agent writeability)

| API | Simplicity | Plain JS / plain objects | Bundle size | Performance | AI-agent writeability |
| --- | --- | --- | --- | --- | --- |
| Vanilla Custom Elements | Low (manual `observedAttributes`, getters, upgrade rescue) | High | 0 | High (you own every byte) | Low — agents reinvent the same footguns |
| Lit | Medium (`@property` / `static properties`) | Medium (decorators or schema object) | ~5 kB+ runtime | High (batched updates) | Medium — decorators + reactive controllers are easy to misuse |
| FAST | Medium (FAAST Element + Observable) | Medium | Larger opinionated runtime | High | Medium — more concepts than Lit for simple props |
| Stencil | Low–medium (compiler + decorators) | Low (build step required) | Optimized output, but toolchain-heavy | High | Medium — agents must “think in Stencil,” not browser |
| Declarative Shadow DOM | High for SSR markup | High (HTML) | 0 (platform) | High for first paint | High for static shells; does not solve reactive props |
| Form-Associated Custom Elements | Niche (forms only) | High (platform `ElementInternals`) | 0 | High | Medium — powerful but easy to get wrong alone |
| **`jods/element` (today on `main`)** | High for store lifecycle | High | **515 B** gzip | High (microtask coalesce + spin cap) | Medium — stores are easy; **host props still manual** |
| **`jods/element` + `static props` (this prototype)** | Higher for the 95% props case | **Highest** (`static props = { … }` defaults) | **983 B** gzip | Same coalesce path | **High** — one plain object; `typeof` defaults replace schema/decorators |

#### Why `static props = { … }` is the biggest gap today

On `main`, `JodsElement` already owns build-once, subscribe/unsubscribe, microtask batching, optional shadow, and `attributeChangedCallback → update()`. What it does **not** own is the host surface every agent still rewrites by hand:

1. **Manual `observedAttributes`** — easy to forget a kebab-case name (`maxItems` vs `max-items`).
2. **Boolean attribute traps** — `disabled="false"` is still present → must use presence semantics (`attr !== null`), which agents routinely get wrong.
3. **Pre-upgrade property shadowing** — `el.maxItems = 20` before `customElements.define` leaves an own property that shadows prototype accessors forever unless rescued.
4. **Manual `this.update()` setters** — every non-attribute prop needs a hand-rolled setter; miss one and the UI stalls.

`static props` collapses all four into one plain object whose **default value's `typeof`** chooses coercion:

- `string` / `number` / `boolean` → kebab-case observed attributes (number NaN → default; boolean → presence).
- `object` / `null` / `undefined` / `function` → JS-only reactive properties (assignment calls `update()`).

No decorators. No `{ type: Number }` DSL. Works with both `define()` and native `customElements.define()`.

#### Prototype measurements (`cursor/dream-wc-reactive-props`)

| Check | Result |
| --- | --- |
| Commit | `1c6bbff27331151e849e2d14c009b6e2f4e42031` |
| `pnpm test:fast:quiet` | **480 passed**, 5 skipped (50 files passed / 1 skipped) — includes **12** new `static props` tests |
| `pnpm type-check` | pass |
| `pnpm lint` | pass |
| `pnpm build` | pass |
| `pnpm size` | pass (scratch budget for element raised **0.55 → 1 kB**) |

**Exact `pnpm size` gzipped bytes** (`size-limit --json`):

| Entry | Before (`main` @ `08e30b4`) | After (prototype) | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | **3,979 B** | **3,979 B** | **0 B** |
| `full main` | **5,337 B** | **5,337 B** | **0 B** |
| `jods/element` | **515 B** | **983 B** | **+468 B** |

Still **under 1 kB gzipped**. Zero core imports; subclasses without `static props` behave exactly as before.

#### Trade-offs & open taste questions for Clay

1. **Direct properties on `this` (`this.count`) vs nested `this.props.count`**
   - Prototype puts accessors on the instance (`this.maxItems`) — matches DOM/`HTMLElement` (and Lit) muscle memory and `.prop=${…}` bindings in #119.
   - Nested `this.props` would avoid clashing with `HTMLElement` members (`id`, `title`, …) but forces every read through a bag and feels less “plain element.”
   - **Lean:** keep direct properties; document reserved-name collisions.

2. **Attribute reflection default `false` (like Lit) vs opt-in**
   - Prototype does **not** reflect property writes back to attributes (JS → DOM attr). Attr → JS works via `attributeChangedCallback`.
   - Reflecting by default doubles churn and surprises for objects; Lit’s default-false is the safer 95% choice.
   - **Lean:** keep non-reflecting; add `static reflect = […]` later only if needed.

3. **camelCase → kebab-case attribute mapping**
   - Prototype always maps (`maxItems` → `max-items`). Agents and HTML authors expect kebab-case in markup.
   - Alternate: require kebab keys in `static props` (ugly in JS) or an explicit `attr:` map (schema creep).
   - **Lean:** keep automatic camelCase → kebab-case.

4. **TypeScript typing (`declare count: number;` on subclass)**
   - Prototype relies on `declare` fields on the subclass (no class field initializers / `#` privates — keeps output tiny).
   - A future `JodsElement<{ count: number }>` generic could type `this.count` without `declare`, at some declaration complexity cost.
   - **Lean:** `declare` is fine for the dream; revisit generics if #119/`define()` factory wants inference.

5. **Composition with `jods/html` (#119) `.prop=${…}` and future auto-tracked stores (after PR #108)**
   - Direct instance props mean a tagged-template helper can do `.maxItems=${() => n}` / `.user=${() => u}` against the same accessors.
   - Once #108 lands (single initial paint + finer multi-store deps), auto-tracked stores could drop the `store = …` / `stores = […]` ceremony; `static props` would still own the **host** surface while stores own **app** state — complementary, not competing.
   - **Risk:** if #119 introduces a non-class functional component, `static props` needs a plain-object twin (`props: { … }` on a define factory).

#### Caveats noticed while prototyping

- **`attributeChangedCallback` runs before `connectedCallback` during upgrade**, so `_pv` may be created from HTML attrs before pre-upgrade own-property rescue runs — rescue must still run when `_pv` already exists (fixed in the prototype).
- **Boolean defaults of `true` fight HTML presence semantics** (missing attr ⇒ `false`). Same footgun as the platform; document it.
- **Subclass `static observedAttributes = […]` replaces** the auto list (by design). Accessors still install on connect; HTML attrs for props won’t sync unless the override includes those names or calls through.
- **No attribute reflection** and **no deep reactivity** for object props (replacing `user` re-renders; mutating `user.name` in place does not).

#### Web Component Dream Backlog (future runs)

- ~~**Auto-tracked stores without `store = …` / `stores = […]`:** after PR #108, explore reading stores during `render()` / `build()` and subscribing only to what was touched (mirror the React fine-grained dream).~~ **Done 2026-12-20** — prototype on `cursor/dream-wc-auto-track` (`bd330150`); see entry above / #214.
- ~~**Light DOM authored children / slots without Shadow DOM**~~ **Done 2026-12-27** — `cursor/dream-wc-light-slots` (`4e5ae4b11`) / #613.
- ~~**Reactive own class fields (`open = false`)**~~ **Done 2026-12-29** - `cursor/dream-wc-own-fields` (`3d13a6ab2`) / #660.
- **Dev-only hint for inert plain fields (Option B of #660):** warn when a field render() read is written later without a re-render; 0 B prod.
- **`static styles` + constructable stylesheets:** `static styles = \`b { … }\`` → `adoptedStyleSheets` once per class (shadow-friendly, shareable). *(Partially shipped via `static styles` + `adoptedStyleSheets` on main — revisit only if gaps remain.)*
- **`define()` plain-object factory ergonomics:** `define('x-badge', { props, shadow, build, render })` that returns a `JodsElement` subclass — friendlier for agents than `class extends` (see also #371).
- **`jods/html` (#119) micro-prototype:** tagged template with `${() => …}` drop zones, `@click=${…}`, `.prop=${…}` against `static props` accessors; measure a separate entry under a tight gzip budget.
- **Optional reflect list / reserved-name warnings** if direct `this.*` props stay the default.

---

## Backlog of Future Dream Ideas (Not Yet Tested)

- **ESM-clean `jods/react` without `require("react")`:** Mostly done on `main` (`reactUtils.ts` already static-imports `react`). Re-verify Vite/browser-native ESM only if a report returns.
- ~~**`jods/preact` fine-grained tracking:**~~ **Done 2026-12-28** - +97 B gzip on `next` (`cursor/dream-preact-fg`, 11 B over 7.45 kB cap) with 50x fewer sibling renders; commented on #605.
- ~~**`Symbol.dispose` on subscribe (#85):**~~ **Done 2026-12-27** — fits on `next` (+20 B); blocked on 5.2.0 main (+22 B over budget).
- ~~**Automatic fine-grained `useJods` on 6.0 next:**~~ **Done 2026-12-27** — +85 B gzip on `jods/react` with ~50× fewer sibling renders (`cursor/dream-react-next-fg-8649`).
- **AI-agent ergonomics audit:** Test how well frontier models write jods apps cold from the README / `AGENTS.md` + types, and find any recurring mistakes in `store`, `computed`, `batch`, `subscribe`, or `jods/element` that the API or TypeScript types could prevent. Loud failures still open in #302.
- **Computed DX & TypeScript ergonomics:** Partially prototyped on 2026-12-20 (`cursor/dream-native-getters`, +71 B gzip on `{ store }`) and memoized on 2026-12-26 (#578, +134 B). Remaining: decide ship vs caveats for 6.0.
- **`jods/watch` (#325):** Side-effect helper (~247 B prototype already sketched in the issue). Not re-measured this run.
