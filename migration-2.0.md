# Migrating to 2.0

> Breaking import-path changes and new features in jods 2.0

# Migrating to jods 2.0

:::note

This page is about an old version. To update an app today, see [Upgrading to version 7](https://jods.run/upgrading.md). Saving and sharing are in `jods/live` there: [Save and share](https://jods.run/guides/save-and-share.md).

:::

jods **2.0.0** is a breaking release relative to **1.1.6**. Optional APIs moved out of the main `jods` entry into subpath imports so typical apps only pay for what they use. Behavior of `history`, `persist`, and `sync` is otherwise the same. Only the import paths changed.

## Import path changes

| Before (1.x) | After (2.0) |
| --- | --- |
| `import { history } from "jods"` | `import { history } from "jods/history"` |
| `import { persist, getPersisted, clearPersisted, … } from "jods"` | `import { persist, getPersisted, clearPersisted, … } from "jods/persist"` |
| `import { createIndexedDBStorage, createAPIStorage, … } from "jods"` (or via persist) | `import { … } from "jods/persist/adapters"` |
| `import { sync, patch, … } from "jods"` | `import { sync, patch, … } from "jods/sync"` |

### Examples

```ts
// Before
import { store, history, persist, sync } from "jods";
import { createIndexedDBStorage } from "jods"; // or from persist re-exports

// After
import { store } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";
import { sync } from "jods/sync";
```

Still on the main entry: `store`, `onUpdate`, `computed` / `isComputed`, `json`, `diff`, and related core types. Batch helpers live on `jods/batch`.

Framework entries (`jods/react`, `jods/preact`, `jods/remix`) and `jods/zod` were already separate and stay that way.

## New in 2.0

### `jods/stream`

One-way event streaming (NDJSON / custom transports). Not part of the main entry:

```ts
import { store } from "jods";
import { stream } from "jods/stream";
```

See [Streaming](https://jods.run/streaming.md).

### Development serializability warnings

In development, `store()` warns (does not throw) when non-JSON-serializable values are assigned: functions (except `computed()`), `Map` / `Set` / `Date`, symbols, `BigInt`, `undefined`, `NaN` / `Infinity`, and circular references. Production builds strip these checks.

## Bundle size

Moving optional APIs out of the main entry roughly halves the full main bundle:

| Entry | ~1.1.6 | 2.0 |
| --- | ---: | ---: |
| Full main `jods` (gzip) | ~11.4 kB | ~5.7-5.8 kB |
| `jods/history` | (in main) | ~2.2 kB |
| `jods/persist` | (in main) | ~2.4 kB |
| `jods/persist/adapters` | (in main / broken entry) | ~1.4 kB |
| `jods/sync` | (in main) | ~3.2 kB |
| `jods/stream` | (not in 1.1.6) | ~1.9 kB |

If you only use `store` / `computed` / `json`, you get the smaller main entry automatically after upgrading. Fix imports for optional APIs you use.
