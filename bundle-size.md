# Bundle Size

> What your app pays for jods, feature by feature, and the size of every entry point

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **4.95 kB** | Your state | `store` |
| `computed` | +386 B | Values that follow other values | `computed` |
| `json` | +830 B | A plain copy of the store | `json` |
| `jods/react` | +197 B | React | `useJods` |
| `jods/preact` | +116 B | Preact | `useJods` |
| `jods/element` | +1.80 kB | Web Components | `JodsElement` |
| `jods/html` | +2.97 kB | HTML templates for them | `html` |
| `jods/persist/local` | +896 B | Save in `localStorage` | `persist` |
| `jods/persist` | +3.62 kB | Save in any storage, with versions and more options | `persist` |
| `jods/history` | +2.91 kB | Undo and time travel | `history` |
| `jods/sync` | +4.59 kB | Two-way sync between tabs or devices | `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +66 B | Run code after a change | `onUpdate` |
| `diff` | +1.32 kB | What changed between two copies | `diff` |
| `jods/react-router` | +3.63 kB | React Router | `defineStore`, `useJods` |
| `jods/remix` | +3.60 kB | Remix | `defineStore`, `useJods` |
| `jods/h` | +260 B | A smaller way to make elements | `h` |
| `jods/list` | +389 B | Lists that keep their rows | `reconcileList` |
| `jods/persist/session` | +567 B | Save in `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +982 B | Save in IndexedDB | `persist` |
| `jods/persist/adapters` | +289 B | IndexedDB for `jods/persist`; there are more like it | `createIndexedDBStorage` |
| `jods/batch` | +833 B | Several writes, one update | `batch` |
| `jods/stream` | +2.27 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +468 B | Translations | `i18n` |
| `jods/zod` | +29 B | A short name for Zod | `j` |

`computed`, `json`, `onUpdate` and `diff` come from `jods`, like `store`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 6.75 kB |
| `store` + `jods/element` + `jods/h` | 7.00 kB |
| `store` + `jods/element` + `jods/html` | 9.67 kB |
| `store` + `jods/react` | 5.15 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 11.56 kB |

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
| `store` | 4.95 kB | 5 kB |
| `jods` | 6.73 kB | 6.8 kB |
| `jods/react` | 10.25 kB | 12 kB |
| `jods/preact` | 9.97 kB | 10 kB |
| `jods/react-router` | 13.02 kB | 15 kB |
| `jods/remix` | 12.99 kB | none |
| `jods/element` | 2.10 kB | 2.1 kB |
| `jods/html` | 3.20 kB | 3.2 kB |
| `jods/h` | 398 B | 500 B |
| `jods/list` | 554 B | 600 B |
| `jods/persist/local` | 1.12 kB | 1.12 kB |
| `jods/persist/session` | 769 B | 770 B |
| `jods/persist/indexeddb` | 1.21 kB | 1.21 kB |
| `jods/persist` | 4.56 kB | 5 kB |
| `jods/persist/adapters` | 1.52 kB | 3 kB |
| `jods/history` | 3.36 kB | 4 kB |
| `jods/batch` | 1.73 kB | 1.8 kB |
| `jods/sync` | 5.30 kB | 5.3 kB |
| `jods/stream` | 3.28 kB | 4 kB |
| `jods/i18n` | 624 B | 1 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 4.4.1, 2026-12-24). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
