# Bundle Size

> What your app pays for jods, feature by feature, and the size of every entry point

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **4.48 kB** | Your state | `store` |
| `computed` | +391 B | Values that follow other values | `computed` |
| `json` | +977 B | A plain copy of the store | `json` |
| `jods/react` | +200 B | React | `useJods` |
| `jods/preact` | +118 B | Preact | `useJods` |
| `jods/element` | +1.79 kB | Web Components | `JodsElement` |
| `jods/html` | +2.99 kB | HTML templates for them | `html` |
| `jods/persist/local` | +1.02 kB | Save in `localStorage` | `persist` |
| `jods/persist` | +4.06 kB | Save in any storage, with versions and more options | `persist` |
| `jods/history` | +3.54 kB | Undo and time travel | `history` |
| `jods/sync` | +4.63 kB | Two-way sync between tabs or devices | `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +65 B | Run code after a change | `onUpdate` |
| `diff` | +1.35 kB | What changed between two copies | `diff` |
| `jods/react-router` | +3.62 kB | React Router | `defineStore`, `useJods` |
| `jods/remix` | +3.59 kB | Remix | `defineStore`, `useJods` |
| `jods/html/hydrate` | +4.17 kB | Adopt matching server HTML | `html` |
| `jods/h` | +289 B | A smaller way to make elements | `h` |
| `jods/list` | +396 B | Lists that keep their rows | `reconcileList` |
| `jods/persist/session` | +627 B | Save in `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +1.25 kB | Save in IndexedDB | `persist` |
| `jods/persist/adapters` | +295 B | IndexedDB for `jods/persist`; there are more like it | `createIndexedDBStorage` |
| `jods/batch` | +892 B | Several writes, one update | `batch` |
| `jods/stream` | +2.33 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +474 B | Translations | `i18n` |
| `jods/zod` | +32 B | A short name for Zod | `j` |

`computed`, `json`, `onUpdate` and `diff` come from `jods`, like `store`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 6.27 kB |
| `store` + `jods/element` + `jods/h` | 6.54 kB |
| `store` + `jods/element` + `jods/html` | 9.20 kB |
| `store` + `jods/react` | 4.68 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 12.12 kB |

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
| `store` | 4.48 kB | 5 kB |
| `jods` | 6.29 kB | 6.8 kB |
| `jods/react` | 10.09 kB | 12 kB |
| `jods/preact` | 9.82 kB | 10 kB |
| `jods/react-router` | 13.01 kB | 15 kB |
| `jods/remix` | 12.99 kB | none |
| `jods/element` | 2.10 kB | 2.1 kB |
| `jods/html` | 3.21 kB | 3.22 kB |
| `jods/html/hydrate` | 4.40 kB | 4.5 kB |
| `jods/h` | 424 B | 500 B |
| `jods/list` | 554 B | 600 B |
| `jods/persist/local` | 1.22 kB | 1.22 kB |
| `jods/persist/session` | 820 B | 820 B |
| `jods/persist/indexeddb` | 1.44 kB | 1.45 kB |
| `jods/persist` | 5.00 kB | 5 kB |
| `jods/persist/adapters` | 1.52 kB | 3 kB |
| `jods/history` | 3.99 kB | 4 kB |
| `jods/batch` | 1.70 kB | 1.8 kB |
| `jods/sync` | 5.30 kB | 5.3 kB |
| `jods/stream` | 3.26 kB | 4 kB |
| `jods/i18n` | 624 B | 1 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 4.10.0, 2026-12-25). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
