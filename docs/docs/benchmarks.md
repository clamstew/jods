---
sidebar_position: 3
---

# Benchmarks

Reproducible runtime and bundle-size comparisons of **jods** against **Valtio** (closest peer: mutable deep proxies), with **Zustand** and **Preact signals** as lighter reference points.

These numbers are **medians of 5 runs** of `pnpm bench:runtime` on the machine described below (plus one `pnpm bench:size` / `pnpm size` pass). Re-run before trusting them on another host — microbenchmarks vary.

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
| Aggregation | median of 5 `pnpm bench:runtime` runs (hz) |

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
- **Fan-out:** with current notify path, jods beats Valtio on the 100-subscriber row in this suite; Zustand still leads among the reference libs.
- Ops/sec are higher-is-better. Treat ratios as approximate (±RME in the raw vitest output).

## Runtime results

Ops per second (hz) from `pnpm bench:runtime` — **median of 5 runs**. Highest in each row is bolded.

### Store creation (medium nested object)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store(state)` | 151,046 |
| valtio | `proxy(state)` | 2,915 |
| zustand | `createStore(() => state)` | **318,565** |
| preact | `signal(state)` | 296,371 |

**Takeaway:** jods creates a medium nested proxy ~**52×** faster than Valtio here. Zustand / Preact win easily — they do not walk the tree installing proxies.

### Shallow write + subscriber notification

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.count = n` + `subscribe` | 613,972 |
| valtio | `state.count = n` + sync `subscribe` | 2,235,324 |
| zustand | `setState({ count })` + `subscribe` | 4,936,517 |
| preact | replace `{ ...value, count }` + `subscribe` | **7,021,113** |

**Takeaway:** **Valtio wins** among the proxy libraries (~**3.6×** jods on this machine). jods still pays for dependency tracking on the write/notify path; the gap is much smaller than older published numbers.

### Deep nested write

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.profile.prefs.nested.meta.version = n` | 444,375 |
| valtio | same path mutation + sync notify | 1,174,904 |
| zustand | immutable nested `setState` | 4,147,576 |
| preact | immutable nested replace | **5,039,545** |

**Takeaway:** **Valtio is faster** than jods on deep proxy writes (~**2.6×**). Immutable libraries look faster here because they are not maintaining nested proxies — different model.

### 1,000 writes in a batch

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `store.batch(() => { …1000 writes })` | 2,645 |
| valtio | 1000 writes, async coalesce (no batch API) | 2,910 |
| zustand | 1000 `setState` calls (no batch API) | 8,785 |
| preact | `batch(() => { …1000 writes })` | **34,923** |

**Takeaway:** **Valtio’s coalesced mutation loop is slightly faster** than jods `batch` (~**1.1×**). jods still guarantees a single sync notification; Valtio’s notify is deferred. Preact’s `batch` is fastest among these APIs.

### Snapshot / JSON serialization

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | `json(store)` after write | **580,675** |
| valtio | `snapshot(state)` after write | 209,684 |
| zustand | `structuredClone(getState())` after write | 26,774 |
| preact | `structuredClone(signal.peek())` after write | 27,218 |

**Takeaway:** **jods wins** here (~**2.8×** Valtio on this machine) — cached roots plus reference-equality structural sharing under the `{ store }` ≤ 5 kB CI boundary. Treat snapshots as read-only.

### Computed engines (like-for-like)

Write + memoized computed read. Compare only engines that cache and track dependencies.

| Library | API | Subscribers | ops/sec (hz) |
| --- | --- | ---: | ---: |
| jods | `computed` read after write | 1 | 489,941 |
| jods | `computed` read after write | 0 | 715,871 |
| preact | `computed` read after write | 1 | 6,426,697 |
| preact | `computed` read after write | 0 | **9,238,468** |
| valtio-reactive | `computed` read after write | 1 | 399,771 |
| valtio-reactive | `computed` read after write | 0 | 366,941 |

**Takeaway:** Against real computed engines (not manual functions), jods leads `valtio-reactive` with **no subscribers** (~**2.0×**) and with **one subscriber** (~**1.2×**), and remains far behind Preact. Subscriber notify still costs (~**1.5×** slower than the no-subscriber jods case). Further computed work should compare against these rows, not against a plain function.

### Manual derive (not like-for-like; reference ceiling)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| valtio | manual function after write | 1,930,224 |
| zustand | selector after `setState` | **6,804,973** |

**Takeaway:** These are **not** memoized computed engines. Keep them as a ceiling / selector reference only.

### Subscriber fan-out (100 subscribers)

| Library | API | ops/sec (hz) |
| --- | --- | ---: |
| jods | write + 100 subscribers | 571,080 |
| valtio | write + 100 sync subscribers | 294,956 |
| zustand | `setState` + 100 subscribers | **4,679,613** |
| preact | write + 100 subscribers | 320,420 |

**Takeaway:** Among proxy peers, **jods beats Valtio** on fan-out (~**1.9×**). Zustand still leads the row among the reference libs. This is a real change from older published numbers that showed jods orders of magnitude behind.

## Bundle size

Measured with the **same** method for every library (`bench/bundle-size.mjs`):

1. Tiny ESM entry importing only the store/create symbol.
2. `esbuild --bundle --minify --format=esm --platform=browser`.
3. `zlib.gzipSync(buffer, { level: 9 })`.

jods is bundled from `dist/index.js`. Competitors use their vanilla / core package entries (`valtio/vanilla`, `zustand/vanilla`, `@preact/signals-core`).

| Library | Import | Minified | Gzipped |
| --- | --- | ---: | ---: |
| jods | `{ store }` | 10.43 kB | 4.04 kB |
| valtio | `{ proxy }` | 2.05 kB | 1.01 kB |
| zustand | `{ createStore }` | 0.34 kB | **0.26 kB** |
| @preact/signals-core | `{ signal }` | 4.55 kB | 1.64 kB |

`pnpm size` (size-limit) reports the same jods `{ store }` import at **3,997 bytes (~4.00 kB)** gzipped — under the **5 kB** CI limit. The table above is the cross-library `bench:size` method (4.04 kB for jods).

**Takeaway:** On minimal core import size, **Valtio, Zustand, and Preact signals are still smaller** than jods. jods’s `{ store }` tree pulls a larger reactive runtime (signals, subscription, batch helpers, structural-sharing `json`, etc.), and stays under the ≤ 5 kB gzip CI boundary.

## Headline summary

| Area | Winner (this run) | Honest note |
| --- | --- | --- |
| Nested proxy **creation** | **jods** over Valtio | Zustand/Preact faster (no deep proxy setup) |
| Shallow / deep **writes** | **Valtio** (vs jods) | jods trails proxy peer (~3.6× / ~2.6×) |
| **Batch** of 1,000 writes | Preact `batch` / Valtio coalesce | jods slightly behind Valtio (~1.1×); still loses this row |
| **Snapshot** | **jods** (~2.8× Valtio) | Cached + dirty-path structural sharing; treat as read-only |
| **Computed (like-for-like)** | Preact; jods ahead of valtio-reactive | Compare memoized engines only |
| **Fan-out** (100 subs) | Zustand; **jods over Valtio** | Proxy-peer win for jods; Zustand still fastest overall |
| **Gzipped core size** | Zustand / Valtio | jods `{ store }` ~4.04 kB (`bench:size`) / ~4.00 kB (size-limit) |

jods’s clearest measured wins against Valtio in this suite are **creating** a medium nested proxy store, **`json()` after write**, **computed** (like-for-like vs `valtio-reactive`), and **100-subscriber fan-out**. Prefer these benches as a map of tradeoffs (dependency-tracked subscribers, batch semantics, size), not as a claim that jods is universally faster.
