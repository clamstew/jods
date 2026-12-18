# jods

## 2.0.0

### Major Changes

- [#61](https://github.com/clamstew/jods/pull/61) [`b0debca`](https://github.com/clamstew/jods/commit/b0debca4af26c5e1748cc3da1a09bc7957e6e6d0) Thanks [@clamstew](https://github.com/clamstew)! - ## 2.0.0
  
  Breaking release since **1.1.6**: optional APIs move to subpath entries so a typical `store` / `computed` / `json` consumer no longer pays for history, persistence, or sync. Also ships `jods/stream` and development-only serializability warnings.
  
  ### BREAKING: import path changes
  
  `history`, `persist` (and related helpers), persist storage adapters, and `sync` (and related helpers) are **no longer exported from the main `jods` entry**. There are no compatibility re-exports (those would defeat the bundle-size win).
  
  | Before | After |
  | --- | --- |
  | `import { history } from "jods"` | `import { history } from "jods/history"` |
  | `import { persist, getPersisted, clearPersisted, … } from "jods"` | `import { persist, getPersisted, clearPersisted, … } from "jods/persist"` |
  | `import { createIndexedDBStorage, createAPIStorage, … } from "jods"` / `jods/persist` | `import { … } from "jods/persist/adapters"` |
  | `import { sync, patch, … } from "jods"` | `import { sync, patch, … } from "jods/sync"` |
  
  Still on the main entry: `store`, `onUpdate`, `computed` / `isComputed`, `json`, `diff`, batch helpers, and related core types. Framework packages (`jods/react`, `jods/preact`, `jods/remix`) and `jods/zod` are unchanged as separate entries.
  
  See the docs migration page: [Migrating to 2.0](https://jods.run/migration-2.0) (or `docs/docs/migration-2.0.md` in this repo).
  
  ### New: `jods/stream`
  
  One-way event streaming over NDJSON / custom transports (`stream`, `fromLineStream`, `streamFromBroadcastChannel`, …). Import from `jods/stream` only — it is not part of the main entry.
  
  ### New: development serializability warnings
  
  In development, `store()` warns (does not throw) when non-JSON-serializable values are assigned (functions, `Map`/`Set`/`Date`, symbols, `BigInt`, `undefined`, `NaN`/`Infinity`, circular refs). Production builds strip these checks via `NODE_ENV` + the debug strip plugin. Fixes [#25](https://github.com/clamstew/jods/issues/25).
  
  ### Bundle size
  
  Full main entry (gzip, size-limit): about **11.4 kB → 5.7–5.8 kB**. Optional features are paid only when imported:
  
  - `jods/history` ≈ 2.2 kB gz
  - `jods/persist` ≈ 2.4 kB gz
  - `jods/persist/adapters` ≈ 1.4 kB gz
  - `jods/sync` ≈ 3.2 kB gz
  - `jods/stream` ≈ 1.9 kB gz
  
  ### Other fixes since 1.1.6
  
  - Production builds bake `NODE_ENV=production` and strip `debug.*` call sites via `vite.strip-debug.js` so browsers do not see `process.env` or debug noise.
  - Remove leftover `console.log` noise and dead React-context scheduling from core.

### Minor Changes

- [#87](https://github.com/clamstew/jods/pull/87) [`9d94c20`](https://github.com/clamstew/jods/commit/9d94c205040790297171c005c9ed4230b6752b87) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/element` subpath with a tiny `JodsElement` base class (and `define` helper) for plain Web Components: one-time `build(root)`, optional `static shadow`, `update()` / attribute re-render, try/catch + spin-capped `render`, subscribe on connect / unsubscribe on disconnect, coalesce renders via `queueMicrotask`. Tree-shaken entry — does not affect `{ store }` size.

### Patch Changes

- [#77](https://github.com/clamstew/jods/pull/77) [`c6e34d7`](https://github.com/clamstew/jods/commit/c6e34d79f29e4f3270b571d0dad4252beed34a3d) Thanks [@clamstew](https://github.com/clamstew)! - `store.batch` / `beginBatch`…`commitBatch` now notify each subscriber once per outermost batch instead of once per write. Signal writes defer callbacks while a batch is open (including nested property writes), then flush a single coalesced notification when the batch ends. Also stops re-applying already-applied top-level values at commit, which shrinks the `{ store }` bundle slightly.

- [#75](https://github.com/clamstew/jods/pull/75) [`bae0cc8`](https://github.com/clamstew/jods/commit/bae0cc8ca98f1bfd6b3308522c9f6e0083457984) Thanks [@clamstew](https://github.com/clamstew)! - Remove stray `console.log` from `computed` dirty-flag updates and tighten the getter's global-`this` check so production builds stay free of debug output (aligned with `vite.strip-debug.js`).

- [#109](https://github.com/clamstew/jods/pull/109) [`d352134`](https://github.com/clamstew/jods/commit/d35213447f45d1cb3e6c6a72607372792945e308) Thanks [@clamstew](https://github.com/clamstew)! - Unify `ComputedValue` into a single type shared across package entries (`jods`, `jods/react`, `jods/preact`, and `src/types`) and update `store()` JSDoc to remove stale `as any` guidance for assigning `computed()`.

- [#110](https://github.com/clamstew/jods/pull/110) [`b7aa6ed`](https://github.com/clamstew/jods/commit/b7aa6ede9c5a11a795560a59e998b4b6b240a8db) Thanks [@clamstew](https://github.com/clamstew)! - Docs: align time-travel API docs with `jods/history`, fix broken links/sidebar orphans, mention `jods/element` in intro and the main entry comment, and harden homepage hero hydration against color-mode mismatch.

- [#125](https://github.com/clamstew/jods/pull/125) [`a5582c8`](https://github.com/clamstew/jods/commit/a5582c873aa41ce447997c13bf9a3b17dcebfe49) Thanks [@clamstew](https://github.com/clamstew)! - Build `dist/` during git/GitHub installs via a `prepare` script so `jods` and `jods/element` resolve without publishing to npm.

- [#106](https://github.com/clamstew/jods/pull/106) [`5267d7e`](https://github.com/clamstew/jods/commit/5267d7ee3fddb73b010e637e40d6190a6afcb6a3) Thanks [@clamstew](https://github.com/clamstew)! - Default `jods/history` to `active: true` so production builds record entries and support undo/redo without passing `{ active: true }`. Pass `{ active: false }` to opt out.

- [#78](https://github.com/clamstew/jods/pull/78) [`9ea3efd`](https://github.com/clamstew/jods/commit/9ea3efdb89bb57e04f3c1c734ae3d93b2b9228c1) Thanks [@clamstew](https://github.com/clamstew)! - Perf: cache `json()` snapshots with structural sharing (reuses [#79](https://github.com/clamstew/jods/issues/79)/[#80](https://github.com/clamstew/jods/issues/80) notifyGeneration + nested dirty keys; cache stays in tree-shakeable `json`). Repeated `json(store)` with no writes returns the same root object. Treat snapshots as read-only. Fixes [#71](https://github.com/clamstew/jods/issues/71).

- [#79](https://github.com/clamstew/jods/pull/79) [`a971129`](https://github.com/clamstew/jods/commit/a971129525cb54c919c2d30b97d0ba5e429cf58b) Thanks [@clamstew](https://github.com/clamstew)! - Fix `store.subscribe()` so whole-store / root-key subscribers are notified on in-place nested writes (and deep deletes / nested array mutations), without cloning parent objects up the chain. Nested notify uses a shared snapshot path (no per-subscriber proxy spread) so the deep-write bench stays competitive while keeping [#72](https://github.com/clamstew/jods/issues/72) semantics. Tracking: [#68](https://github.com/clamstew/jods/issues/68) / [#72](https://github.com/clamstew/jods/issues/72).

- [#80](https://github.com/clamstew/jods/pull/80) [`57de50d`](https://github.com/clamstew/jods/commit/57de50ded434dbf5526683eb8dd33caadd7ff9c9) Thanks [@clamstew](https://github.com/clamstew)! - Perf: drop unused `makeReactive` from the get trap (dead after nested live-proxy work in [#79](https://github.com/clamstew/jods/issues/79)). Shared-snapshot notify for [#69](https://github.com/clamstew/jods/issues/69) landed on main via [#79](https://github.com/clamstew/jods/issues/79); this PR keeps the regression tests and shrinks the `{ store }` import (~4.3 kB → ~3.87 kB gzip). Refs [#69](https://github.com/clamstew/jods/issues/69).

- [#76](https://github.com/clamstew/jods/pull/76) [`aa77536`](https://github.com/clamstew/jods/commit/aa7753646b560c3702e17ae14d9bd967768542f1) Thanks [@clamstew](https://github.com/clamstew)! - Shrink the gzipped size of a minimal `import { store } from "jods"` by about 17% (≈4.55 kB → ≈3.74 kB via size-limit / esbuild minify + gzip).
  
  - Attach `batch` / `beginBatch` / `commitBatch` as non-enumerable proxy-target properties so snapshots and subscribers no longer need delete-cleanup of those methods
  - Move the computed-definition registry behind a hook installed by `jods/history`, so store-only apps do not pay for history bookkeeping
  - Split `isComputed` / `markAllComputedDirty` into `computed-value.ts` so the `computed()` factory tree-shakes out of a `{ store }` import
  - Slim `batch.ts` (drop WeakRef/named-batch/debug noise and redundant computed force-eval); leave notification coalescing to [#70](https://github.com/clamstew/jods/issues/70)
