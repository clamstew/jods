---
sidebar_position: 3
---

# Benchmarks

Reproducible runtime and bundle-size comparisons of **jods** against **Valtio** (closest peer: mutable deep proxies), with **Zustand** and **Preact signals** as lighter reference points.

These numbers come from a single measured run on the machine described below. Re-run before trusting them on another host — microbenchmarks vary.

> **Note:** A narrative competitors comparison page (`comparison.md`) may land via a separate PR. When that page exists on `main`, cross-link it here.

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

There is an optional GitHub Actions workflow (`.github/workflows/bench.yml`) gated on `workflow_dispatch` — it is **not** part of required CI.

Sources live in [`bench/`](https://github.com/clamstew/jods/tree/main/bench) and are excluded from the published npm package (`"files": ["dist"]`).

## Environment (this run)

| | |
| --- | --- |
| Date | 2026-12-17 |
| OS | Ubuntu 24.04.5 LTS (linux 6.12.115+, x64) |
| CPU | Intel Xeon (4 vCPUs) |
| Memory | ~15.6 GiB |
| Node | v22.24.0 |
| Tooling | vitest `1.6.1` bench, esbuild `0.21.5`, zlib gzip level 9 |
| Library versions | jods `1.1.6`, valtio `2.3.2`, `valtio-reactive` `0.2.0`, zustand `5.1.0`, `@preact/signals-core` `1.15.0` |

Runtime benches import jods from source with production `define` (debug logging off). Bundle size measures jods from built `dist/index.js`.

## Caveats (read before the tables)

- **jods vs Valtio** are the fairest pair (mutable deep proxies + subscribe). Zustand and Preact signals are included as references, not drop-in equivalents.
- **Zustand** stores a plain object and updates immutably via `setState`. Deep writes pay for spreading; there is no deep proxy.
- **Preact signals** here use a single `signal(object)` (not a tree of nested signals). Nested updates replace object slices. `@preact/signals-core` also exposes `batch()` / `computed()`.
- **Subscriber benches** use **synchronous** notification where possible (jods always; Valtio via `subscribe(..., true)`). Valtio’s **default** subscribe is async and coalesces — important for the batch suite.
- **Batch (1,000 writes):** jods uses `store.batch` (one notify). Valtio has **no** `batch` API; the bench applies 1,000 sync mutations with default async subscribe (notifications coalesce after the loop). Zustand runs 1,000 `setState` calls (no batch API). Preact uses `batch()`.
- **Snapshots:** jods `json()` and Valtio `snapshot()` both use structural sharing / caching — we mutate before each sample so each op does real work. Zustand / Preact clone with `structuredClone` after a write so the work is comparable to producing a plain tree (raw `getState()` / `.value` would be near-free reference reads).
- **Computed (like-for-like):** only first-class memoized engines — jods `computed`, Preact `computed`, and [`valtio-reactive`](https://github.com/valtiojs/valtio-reactive) `computed` (vanilla Valtio has no built-in memoized compute). Each is measured **with and without** a root subscriber so notify cost is visible separately from recompute cost.
- **Manual derive (reference ceiling):** a plain Valtio function read and a Zustand selector are kept in a separate table. They are **not** memoized computed engines — treat them as ceilings, not peers.
- **jods fan-out** currently shallow-copies the proxy into each subscriber callback; that shows up clearly in the 100-subscriber row.
- Ops/sec are higher-is-better. Treat ratios as approximate (±RME in the raw vitest output).

## Runtime results

Ops per second (hz) from `pnpm bench:runtime`. Highest in each row is bolded.

### Store creation (medium nested object)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store(state)` | 40,455 |
| valtio | `proxy(state)` | 2,656 |
| zustand | `createStore(() => state)` | 322,841 |
| preact | `signal(state)` | **326,563** |

**Takeaway:** jods creates a medium nested proxy ~**15×** faster than Valtio here. Zustand / Preact win easily — they do not walk the tree installing proxies.

### Shallow write + subscriber notification

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.count = n` + `subscribe` | 82,579 |
| valtio | `state.count = n` + sync `subscribe` | 2,209,112 |
| zustand | `setState({ count })` + `subscribe` | 4,941,341 |
| preact | replace `{ ...value, count }` + `subscribe` | **6,801,579** |

**Takeaway:** **Valtio wins** among the proxy libraries (~**27×** jods on this machine). jods pays for dependency tracking and per-notify state shaping.

### Deep nested write

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.profile.prefs.nested.meta.version = n` | 501,825 |
| valtio | same path mutation + sync notify | 1,241,326 |
| zustand | immutable nested `setState` | 4,132,795 |
| preact | immutable nested replace | **5,014,299** |

**Takeaway:** **Valtio is faster** than jods on deep proxy writes (~**2.5×**). Immutable libraries look faster here because they are not maintaining nested proxies — different model.

### 1,000 writes in a batch

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.batch(() => { …1000 writes })` | 1,553 |
| valtio | 1000 writes, async coalesce (no batch API) | 3,131 |
| zustand | 1000 `setState` calls (no batch API) | 8,873 |
| preact | `batch(() => { …1000 writes })` | **36,027** |

**Takeaway:** **Valtio’s coalesced mutation loop is faster** than jods `batch` (~**2×**). jods still guarantees a single sync notification; Valtio’s notify is deferred. Preact’s `batch` is fastest among these APIs.

### Snapshot / JSON serialization

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `json(store)` after write | **431,473** |
| valtio | `snapshot(state)` after write | 164,494 |
| zustand | `structuredClone(getState())` after write | 20,964 |
| preact | `structuredClone(signal.peek())` after write | 23,726 |

**Takeaway:** **jods wins** here (~**2.6×** Valtio on this machine) — cached roots plus reference-equality structural sharing under the hard `{ store }` ≤ 4.0 kB budget. Treat snapshots as read-only.

### Computed engines (like-for-like)

Write + memoized computed read. Compare only engines that cache and track dependencies.

| Library | API | Subscribers | ops/sec (hz) |
| --- | --- | ---: | ---: |
| jods | `computed` read after write | 1 | 73,400 |
| jods | `computed` read after write | 0 | 504,658 |
| preact | `computed` read after write | 1 | 6,658,545 |
| preact | `computed` read after write | 0 | **9,112,893** |
| valtio-reactive | `computed` read after write | 1 | 405,061 |
| valtio-reactive | `computed` read after write | 0 | 384,651 |

**Takeaway:** Against real computed engines (not manual functions), jods with **no subscribers** is competitive with `valtio-reactive` (~**1.2×** ahead here) and still far behind Preact. With **one subscriber**, notify overhead dominates (~**6.9×** slower than the no-subscriber jods case). Further computed work should compare against these rows, not against a plain function.

### Manual derive (not like-for-like; reference ceiling)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| valtio | manual function after write | 2,021,266 |
| zustand | selector after `setState` | **6,494,813** |

**Takeaway:** These are **not** memoized computed engines. Keep them as a ceiling / selector reference only.

### Subscriber fan-out (100 subscribers)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | write + 100 subscribers | 960 |
| valtio | write + 100 sync subscribers | 309,419 |
| zustand | `setState` + 100 subscribers | **4,643,323** |
| preact | write + 100 subscribers | 309,617 |

**Takeaway:** **Valtio (and the reference libs) crush jods** on fan-out. jods currently shallow-copies state into each subscriber; that dominates this row and is an honest weakness of the current notify path.

## Bundle size

Measured with the **same** method for every library (`bench/bundle-size.mjs`):

1. Tiny ESM entry importing only the store/create symbol.
2. `esbuild --bundle --minify --format=esm --platform=browser`.
3. `zlib.gzipSync(buffer, { level: 9 })`.

jods is bundled from `dist/index.js`. Competitors use their vanilla / core package entries (`valtio/vanilla`, `zustand/vanilla`, `@preact/signals-core`).

| Library | Import | Minified | Gzipped |
| --- | --- | ---: | ---: |
| jods | `{ store }` | 14.50 kB | 4.55 kB |
| valtio | `{ proxy }` | 2.05 kB | **1.01 kB** |
| zustand | `{ createStore }` | 0.34 kB | **0.26 kB** |
| @preact/signals-core | `{ signal }` | 4.55 kB | 1.64 kB |

**Takeaway:** On minimal core import size, **Valtio, Zustand, and Preact signals are smaller** than jods. jods’s `{ store }` tree still pulls a larger reactive runtime (signals, subscription, batch helpers, etc.). `{ store }` size is unchanged by the computed cleanup in this suite (`computed` is not part of that import tree today).

## Headline summary

| Area | Winner (this run) | Honest note |
| --- | --- | --- |
| Nested proxy **creation** | **jods** over Valtio | Zustand/Preact faster (no deep proxy setup) |
| Shallow / deep **writes** | **Valtio** (vs jods) | jods trails proxy peer |
| **Batch** of 1,000 writes | **Valtio** coalesce / Preact `batch` | jods `batch` is slowest here |
| **Snapshot** | **jods** (~2.6× Valtio) | Cached + dirty-path structural sharing; treat as read-only |
| **Computed (like-for-like)** | Preact / valtio-reactive | Compare memoized engines only; subscriber notify still dominates jods |
| **Fan-out** (100 subs) | Zustand / Valtio | jods notify path copies per subscriber |
| **Gzipped core size** | Zustand / Valtio | jods larger minimal `{ store }` |

jods’s clearest measured wins against Valtio in this suite are **creating** a medium nested proxy store and **`json()` after write**. Prefer these benches as a map of tradeoffs (dependency-tracked subscribers, batch semantics, size), not as a claim that jods is universally faster.
