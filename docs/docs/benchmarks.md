---
sidebar_position: 3
---

# Benchmarks

Reproducible runtime and bundle-size comparisons of **jods** against **Valtio** (closest peer: mutable deep proxies), with **Zustand** and **Preact signals** as lighter reference points.

These numbers are **medians of 5 runs** of `pnpm bench:runtime` on the machine described below (plus one `pnpm bench:size` / `pnpm size` pass), measured at the top of the #88→#90→#91→#89→#92 performance stack. Review fixes on #97/#99/#100 (including the batch computed-only notify fix) trade the global-only notify fast path for correctness, so expect lower shallow/fan-out/deep than older pre-fix tips; batch/`json()` gains remain. Tables below are refreshed when this tip is re-benched after rebasing onto current main. Re-run before trusting them on another host. Microbenchmarks vary.

For a narrative competitors overview, see the [Comparison](./comparison) page.

## How to run

From the repo root (requires `pnpm install`; bundle size also needs `pnpm build`):

```bash
pnpm build   # needed for jods dist in bench:size
pnpm bench   # runtime + bundle size
```

Or separately:

```bash
pnpm bench:runtime   # vitest bench (DEBUG=none / NODE_ENV=production)
pnpm bench:size      # esbuild minify + gzip
```

There is an optional GitHub Actions workflow (`.github/workflows/bench.yml`) gated on `workflow_dispatch`. It is **not** part of required CI.

Sources live in [`bench/`](https://github.com/clamstew/jods/tree/main/bench) and are excluded from the published npm package (`"files": ["dist"]`).

## Environment (this run)

| | |
| --- | --- |
| Date | 2026-12-18 |
| OS | Ubuntu 24.04.5 LTS (linux 6.12.120+, x64) |
| CPU | Intel Xeon (4 vCPUs) |
| Memory | ~15.6 GiB |
| Node | v22.24.0 |
| Tooling | vitest `1.6.1` bench, esbuild `0.21.5`, zlib gzip level 9 |
| Library versions | jods `1.1.6`, valtio `2.3.2`, `valtio-reactive` `0.2.0`, zustand `5.1.0`, `@preact/signals-core` `1.15.0` |
| Aggregation | median of 5 `pnpm bench:runtime` runs (hz) |
| Stack tip | `#92` lazy nested signals + per-object versions (on `#89` / `#91` / `#90` / `#88`), including review fixes |

Runtime benches import jods from source with production `define` (debug logging off). Bundle size measures jods from built `dist/index.js`.

## Caveats (read before the tables)

- **jods vs Valtio** are the fairest pair (mutable deep proxies + subscribe). Zustand and Preact signals are included as references, not drop-in equivalents.
- **Zustand** stores a plain object and updates immutably via `setState`. Deep writes pay for spreading; there is no deep proxy.
- **Preact signals** here use a single `signal(object)` (not a tree of nested signals). Nested updates replace object slices. `@preact/signals-core` also exposes `batch()` / `computed()`.
- **Subscriber benches** use **synchronous** notification where possible (jods always; Valtio via `subscribe(..., true)`). Valtio’s **default** subscribe is async and coalesces, which matters for the batch suite.
- **Batch (1,000 writes):** jods uses `batch(store, fn)` from `jods/batch` (one notify). Valtio has **no** `batch` API; the bench applies 1,000 sync mutations with default async subscribe (notifications coalesce after the loop). Zustand runs 1,000 `setState` calls (no batch API). Preact uses `batch()`.
- **Snapshots:** jods `json()` and Valtio `snapshot()` both use structural sharing / caching. We mutate before each sample so each op does real work. Zustand / Preact clone with `structuredClone` after a write so the work is comparable to producing a plain tree (raw `getState()` / `.value` would be near-free reference reads).
- **Computed (like-for-like):** only first-class memoized engines: jods `computed`, Preact `computed`, and [`valtio-reactive`](https://github.com/valtiojs/valtio-reactive) `computed` (vanilla Valtio has no built-in memoized compute). Each is measured **with and without** a root subscriber so notify cost is visible separately from recompute cost.
- **Manual derive (reference ceiling):** a plain Valtio function read and a Zustand selector are kept in a separate table. They are **not** memoized computed engines. Treat them as ceilings, not peers.
- **Fan-out:** with current notify path, jods beats Valtio on the 100-subscriber row in this suite; Zustand still leads among the reference libs.
- Ops/sec are higher-is-better. Treat ratios as approximate (±RME in the raw vitest output).

## Runtime results

Ops per second (hz) from `pnpm bench:runtime`, **median of 5 runs**. Highest in each row is bolded.

### Store creation (medium nested object)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store(state)` | 155,896 |
| valtio | `proxy(state)` | 3,141 |
| zustand | `createStore(() => state)` | 315,754 |
| preact | `signal(state)` | **324,184** |

**Takeaway:** jods creates a medium nested proxy ~**50×** faster than Valtio here. Zustand / Preact win easily because they do not walk the tree installing proxies.

### Shallow write + subscriber notification

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.count = n` + `subscribe` | 1,465,042 |
| valtio | `state.count = n` + sync `subscribe` | 2,029,762 |
| zustand | `setState({ count })` + `subscribe` | 4,939,485 |
| preact | replace `{ ...value, count }` + `subscribe` | **7,093,004** |

**Takeaway:** **Valtio still leads** among the proxy libraries (~**1.4×** jods here). jods is past 1M ops/s after the #88 shallow-write work, but notify + dependency tracking still trail Valtio.

### Deep nested write

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.profile.prefs.nested.meta.version = n` | 785,937 |
| valtio | same path mutation + sync notify | 1,223,419 |
| zustand | immutable nested `setState` | 3,967,251 |
| preact | immutable nested replace | **4,943,812** |

**Takeaway:** **Valtio remains faster** than jods on deep proxy writes (~**1.6×**). Child-proxy caching (#89) helped; lazy nested signals (#92) do not yet close the gap when a whole-store subscriber is present. Notify still dominates. Immutable libraries look faster because they are not maintaining nested proxies.

### 1,000 writes in a batch

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `batch(store, () => { …1000 writes })` | **3,071** |
| valtio | 1000 writes, async coalesce (no batch API) | 3,008 |
| zustand | 1000 `setState` calls (no batch API) | 8,794 |
| preact | `batch(() => { …1000 writes })` | 34,890 |

**Takeaway:** jods `batch` is now **roughly tied** with Valtio’s coalesced mutation loop on this machine (after #90). Preact’s `batch` remains fastest among these APIs. jods still guarantees a single sync notification; Valtio’s notify is deferred.

### Snapshot / JSON serialization

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `json(store)` after write | **775,431** |
| valtio | `snapshot(state)` after write | 230,549 |
| zustand | `structuredClone(getState())` after write | 26,496 |
| preact | `structuredClone(signal.peek())` after write | 25,813 |

**Takeaway:** **jods wins** here (~**3.4×** Valtio on this machine) with cached roots plus reference-equality structural sharing under the `{ store }` ≤ 5 kB CI boundary. Treat snapshots as read-only.

### Computed engines (like-for-like)

Write + memoized computed read. Compare only engines that cache and track dependencies.

| Library | API | Subscribers | ops/sec (hz) |
| --- | --- | ---: | ---: |
| jods | `computed` read after write | 1 | 785,199 |
| jods | `computed` read after write | 0 | 951,897 |
| preact | `computed` read after write | 1 | 6,883,839 |
| preact | `computed` read after write | 0 | **9,631,709** |
| valtio-reactive | `computed` read after write | 1 | 443,899 |
| valtio-reactive | `computed` read after write | 0 | 422,163 |

**Takeaway:** Against real computed engines (not manual functions), jods is ahead of `valtio-reactive` (~**2.3×** with no subscribers here) after #91, and still far behind Preact. With **one subscriber**, notify overhead still matters but is much closer to the no-subscriber case than older builds.

### Manual derive (not like-for-like; reference ceiling)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| valtio | manual function after write | 1,996,903 |
| zustand | selector after `setState` | **6,770,385** |

**Takeaway:** These are **not** memoized computed engines. Keep them as a ceiling / selector reference only.

### Subscriber fan-out (100 subscribers)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | write + 100 subscribers | 1,148,325 |
| valtio | write + 100 sync subscribers | 311,928 |
| zustand | `setState` + 100 subscribers | **4,979,041** |
| preact | write + 100 subscribers | 328,366 |

**Takeaway:** Among proxy peers, **jods beats Valtio** on fan-out. Zustand still leads the row among the reference libs.

## Bundle size

Measured with the **same** method for every library (`bench/bundle-size.mjs`):

1. Tiny ESM entry importing only the store/create symbol.
2. `esbuild --bundle --minify --format=esm --platform=browser`.
3. `zlib.gzipSync(buffer, { level: 9 })`.

jods is bundled from `dist/index.js`. Competitors use their vanilla / core package entries (`valtio/vanilla`, `zustand/vanilla`, `@preact/signals-core`).

| Library | Import | Minified | Gzipped |
| --- | --- | ---: | ---: |
| jods | `{ store }` | 10.26 kB | 4.03 kB |
| valtio | `{ proxy }` | 2.05 kB | **1.01 kB** |
| zustand | `{ createStore }` | 0.34 kB | **0.26 kB** |
| @preact/signals-core | `{ signal }` | 4.55 kB | 1.64 kB |

`pnpm size` (size-limit) measures the same jods `{ store }` import against the **5 kB** CI limit (raised on main via #126). The table above is the cross-library `bench:size` method. Re-run `pnpm size` / `pnpm bench:size` on this tip for the exact byte count after rebase and review fixes.

**Takeaway:** On minimal core import size, **Valtio, Zustand, and Preact signals are still smaller** than jods. jods’s `{ store }` tree pulls a larger reactive runtime (signals, subscription, batch helpers, structural-sharing `json`, etc.), and stays under the ≤ 5 kB gzip CI boundary.

## Headline summary

| Area | Winner (this run) | Honest note |
| --- | --- | --- |
| Nested proxy **creation** | **jods** over Valtio | Zustand/Preact faster (no deep proxy setup) |
| Shallow / deep **writes** | **Valtio** (vs jods) | jods past 1M shallow; deep still short of Valtio |
| **Batch** of 1,000 writes | **jods ≈ Valtio** / Preact `batch` | #90 made jods competitive with Valtio coalesce |
| **Snapshot** | **jods** (~3.4× Valtio) | Cached + dirty-path structural sharing; treat as read-only |
| **Computed (like-for-like)** | Preact; jods > valtio-reactive | #91 closed most of the old gap vs valtio-reactive |
| **Fan-out** (100 subs) | Zustand; **jods over Valtio** | Proxy-peer win for jods; Zustand still fastest overall |
| **Gzipped core size** | Zustand / Valtio | jods larger minimal `{ store }` (≤ 5 kB CI) |

jods’s clearest measured wins against Valtio in this suite are **creating** a medium nested proxy store, **`json()` after write**, **computed** (like-for-like vs `valtio-reactive`), and **100-subscriber fan-out**. Prefer these benches as a map of tradeoffs (dependency-tracked subscribers, batch semantics, size), not as a claim that jods is universally faster.
