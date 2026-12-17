---
"jods": patch
---

Shrink the gzipped size of a minimal `import { store } from "jods"` by about 17% (≈4.55 kB → ≈3.74 kB via size-limit / esbuild minify + gzip).

- Attach `batch` / `beginBatch` / `commitBatch` as non-enumerable proxy-target properties so snapshots and subscribers no longer need delete-cleanup of those methods
- Move the computed-definition registry behind a hook installed by `jods/history`, so store-only apps do not pay for history bookkeeping
- Split `isComputed` / `markAllComputedDirty` into `computed-value.ts` so the `computed()` factory tree-shakes out of a `{ store }` import
- Slim `batch.ts` (drop WeakRef/named-batch/debug noise and redundant computed force-eval); leave notification coalescing to #70
