# Bundle Size

> Measured gzipped sizes for every jods entry point, and how to mix and match subpath imports

# 🪶 Bundle Size

jods is modular on purpose. Import only what you use. Unused subpaths add **0 B** to your bundle.

Numbers below are from `pnpm build` + `pnpm size` (size-limit: esbuild bundle, minify, gzip) on the current tree. Framework and Zod entries **exclude** their peer dependencies (`react`, `preact`, `react-router`, `@remix-run/*`, `zod`). Re-run locally before trusting another machine's digits. Budgets live in [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

For competitive runtime/size context, see [Benchmarks](https://jods.run/benchmarks.md). For the homepage comparison snapshot, see [Comparison](https://jods.run/comparison.md).

## 📊 Measured entry sizes (gzip)

| Entry | Import | Gzipped | Peers excluded |
| --- | --- | ---: | --- |
| Core `{ store }` | `import { store } from "jods"` | **4.90 kB** | - |
| Full main `jods` | `import * from "jods"` | 6.69 kB | - |
| `jods/batch` | `jods/batch` | 1.74 kB | - |
| `jods/element` | `jods/element` | 1.99 kB | - |
| `jods/h` | `jods/h` | 401 B | - |
| `jods/html` | `jods/html` | 3.04 kB | - |
| `jods/list` | `jods/list` | 554 B | - |
| `jods/i18n` | `jods/i18n` | 624 B | - |
| `jods/history` | `jods/history` | 3.27 kB | - |
| `jods/persist` | `jods/persist` | 4.62 kB | - |
| `jods/persist/local` | `jods/persist/local` | 741 B | - |
| `jods/persist/session` | `jods/persist/session` | 742 B | - |
| `jods/persist/indexeddb` | `jods/persist/indexeddb` | 1.10 kB | - |
| `jods/persist/adapters` | `jods/persist/adapters` | 1.52 kB | - |
| `jods/sync` | `jods/sync` | 5.25 kB | - |
| `jods/stream` | `jods/stream` | 3.28 kB | - |
| `jods/zod` | `jods/zod` | 1.20 kB | `zod` |
| `jods/react` | `jods/react` | 10.18 kB | `react`, `react-dom` |
| `jods/preact` | `jods/preact` | 9.98 kB | `preact` |
| `jods/remix` | `jods/remix` | 13.34 kB | `react`, `@remix-run/*` |
| `jods/react-router` | `jods/react-router` | 14.14 kB | `react`, `react-router` |

:::note
`jods/zod` and `jods/remix` are measured with the same size-limit method as the CI entries (they are not in `.size-limit.json` today). CI enforces the `{ store }` ≤ **5 kB**, `jods/batch` ≤ **1.8 kB**, `jods/element` ≤ **2 kB**, `jods/h` ≤ **500 B**, `jods/html` ≤ **3.1 kB**, `jods/list` ≤ **600 B**, `jods/i18n` ≤ **1 kB**, `jods/persist/local` / `jods/persist/session` ≤ **750 B**, and `jods/persist/indexeddb` ≤ **1.2 kB** budgets.
:::

## 🧩 Mix and match

Subpath imports are tree-shake-friendly and independent of the main entry's optional APIs. Pull in only the modules your app needs.

### Vanilla store only

```js
import { store, computed, json } from "jods";
```

**4.94 kB** gzipped for `{ store }` (full main is **6.76 kB** if you import everything from `"jods"`). Add `jods/batch` (**1.74 kB**) only when you need coalesced updates.

### Store + Web Components / HTML templates

```js
import { store } from "jods";
import { define } from "jods/element";
// pick a markup helper only if you need it:
// import { h } from "jods/h";       // +401 B
// import { html } from "jods/html"; // +3.07 kB
// import { reconcileList } from "jods/list"; // +554 B
```

Core store + **1.96 kB** for `jods/element`. Add `jods/h` (**401 B**) for hyperscript or `jods/html` (**3.04 kB**) for tagged templates. Add `jods/list` (**554 B**) for keyed rows. Unused helpers stay at 0 bytes.

`JodsElement.render()` may return an `html\`...\`` result, or a `Node` / `Node[]` from `h(...)`. The element mounts `html` through `Symbol.for("jods.render")` and mounts nodes with `replaceChildren`. Importing `jods/element` does not pull in `jods/html` or `jods/list`.

### React app + persistence + undo/redo

```js
import { store } from "jods";
import { useJods } from "jods/react";
import { persist } from "jods/persist";
import { history } from "jods/history";
```

React binding (**10.18 kB**, React itself not counted) + persist (**4.62 kB**) + history (**3.27 kB**), on top of the core store you already use.

### Full-stack React Router / Remix

```js
// React Router 7+
import { defineStore, useJods } from "jods/react-router";

// or Remix
import { defineStore, useJods } from "jods/remix";
```

**14.14 kB** gzipped for the React Router entry (framework peers excluded). Add `jods/persist`, `jods/sync`, `jods/stream`, or `jods/batch` only when those features appear in the import graph.

## 🛠️ How to re-measure

```bash
pnpm build
pnpm size
```

Optional: `pnpm bench:size` for the cross-library `bench/bundle-size.mjs` method used on the [Benchmarks](https://jods.run/benchmarks.md) page (same idea, slightly different pipeline than size-limit).

## 💡 Tips

- Prefer named imports (`{ store }`) over `import * as jods` when you only need core APIs.
- Keep optional features on their subpaths (`jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, …) so apps that never import them pay nothing.
- Framework hooks live on `jods/react`, `jods/preact`, `jods/remix`, and `jods/react-router`. They are not pulled in by a vanilla `jods` import.
