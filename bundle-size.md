# Bundle Size

> What your app pays for jods, feature by feature, and the size of every entry point

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **2.99 kB** | Your state | `store` |
| `computed` | +438 B | Values that follow other values | `computed` |
| `json` | +826 B | A plain copy of the store | `json` |
| `jods/react` | +1.28 kB | React | `useJods` |
| `jods/preact` | +504 B | Preact | `useJods` |
| `jods/element` | +1.43 kB | Web Components | `JodsElement` |
| `jods/html` | +3.06 kB | HTML templates for them | `html` |
| `jods/persist/local` | +1.54 kB | Save in `localStorage` | `persist` |
| `jods/persist` | +3.58 kB | Save in any storage, with versions and more options | `persist` |
| `jods/history` | +1.52 kB | Undo and time travel | `history` |
| `jods/sync` | +4.30 kB | Two-way sync between tabs or devices | `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +44 B | Run code after a change | `onUpdate` |
| `diff` | +1.16 kB | What changed between two copies | `diff` |
| `jods/diff` | +1.21 kB | The same `diff`, as its own entry | `diff` |
| `jods/html/hydrate` | +3.87 kB | Adopt matching server HTML | `html` |
| `jods/h` | +275 B | A smaller way to make elements | `h` |
| `jods/list` | +445 B | Lists that keep their rows | `reconcileList` |
| `jods/persist/session` | +643 B | Save in `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1.28 kB | Save in IndexedDB | `persist` |
| `jods/persist/adapters` | +289 B | IndexedDB for `jods/persist`; there are more like it | `createIndexedDBStorage` |
| `jods/batch` | +230 B | Several writes, one update | `batch` |
| `jods/stream` | +1.69 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +475 B | Translations | `i18n` |
| `jods/zod` | +26 B | A short name for Zod | `j` |

`computed`, `json` and `onUpdate` come from `jods`, like `store`. `diff` comes from `jods/diff`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 4.42 kB |
| `store` + `jods/element` + `jods/h` | 4.68 kB |
| `store` + `jods/element` + `jods/html` | 7.44 kB |
| `store` + `jods/react` | 4.27 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 9.25 kB |

## Is that small? {#compared}

It depends on what you compare. Zustand, Valtio and Preact Signals are smaller than jods. Redux Toolkit is bigger when you use it the usual way, with `configureStore` and `createSlice`. `configureStore` alone is 2.44 kB, which is smaller than jods. See [the sizes side by side](https://jods.run/benchmarks.md#size).

If size matters most:

- Use `jods/persist/local` instead of `jods/persist` when `localStorage` is enough.
- Use `jods/h` instead of `jods/html` for Web Components. You then keep the elements yourself. See [When to use which](https://jods.run/guides/web-components.md#when-to-use-which).
- For one small widget, you may not need jods. See [by hand](https://jods.run/guides/web-components.md#by-hand).

## Whole entries and limits {#whole-entries}

This part is for people who work on jods. It shows each entry with everything in it, and the `store` it brings along. **Do not add these numbers up:** the shared code would count several times.

CI fails when an entry goes over its limit in [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entry | Everything in it (gzip) | Limit |
| --- | ---: | ---: |
| `store` | 2.99 kB | 2.99 kB |
| `jods` | 4.32 kB | 4.33 kB |
| `jods/react` | 8.67 kB | 8.68 kB |
| `jods/preact` | 7.90 kB | 7.91 kB |
| `jods/element` | 2.57 kB | 2.70 kB |
| `jods/html` | 3.22 kB | 3.70 kB |
| `jods/html/hydrate` | 4.04 kB | 4.5 kB |
| `jods/h` | 424 B | 475 B |
| `jods/list` | 584 B | 600 B |
| `jods/persist/local` | 2.81 kB | 2.81 kB |
| `jods/persist/session` | 823 B | 823 B |
| `jods/persist/indexeddb` | 1.45 kB | 1.45 kB |
| `jods/persist` | 4.48 kB | 4.50 kB |
| `jods/persist/adapters` | 1.52 kB | 1.60 kB |
| `jods/history` | 3.75 kB | 3.75 kB |
| `jods/batch` | 1.51 kB | 1.60 kB |
| `jods/sync` | 5.01 kB | 5.02 kB |
| `jods/stream` | 3.13 kB | 3.20 kB |
| `jods/i18n` | 624 B | 700 B |
| `jods/diff` | 1.65 kB | 1.65 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 6.2.4, 2027-01-01). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
