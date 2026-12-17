---
"jods": major
---

## 2.0.0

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
