# Bundle Size

> What your app pays for jods, feature by feature, and the size of every entry point

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **4.46 kB** | Your state | `store` |
| `computed` | +388 B | Values that follow other values | `computed` |
| `json` | +842 B | A plain copy of the store | `json` |
| `jods/react` | +196 B | React | `useJods` |
| `jods/preact` | +116 B | Preact | `useJods` |
| `jods/element` | +1.77 kB | Web Components | `JodsElement` |
| `jods/html` | +2.97 kB | HTML templates for them | `html` |
| `jods/persist/local` | +952 B | Save in `localStorage` | `persist` |
| `jods/persist` | +3.62 kB | Save in any storage, with versions and more options | `persist` |
| `jods/history` | +3.02 kB | Undo and time travel | `history` |
| `jods/sync` | +4.58 kB | Two-way sync between tabs or devices | `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +63 B | Run code after a change | `onUpdate` |
| `diff` | +1.33 kB | What changed between two copies | `diff` |
| `jods/react-router` | +3.61 kB | React Router | `defineStore`, `useJods` |
| `jods/remix` | +3.58 kB | Remix | `defineStore`, `useJods` |
| `jods/h` | +261 B | A smaller way to make elements | `h` |
| `jods/list` | +393 B | Lists that keep their rows | `reconcileList` |
| `jods/persist/session` | +561 B | Save in `sessionStorage` | `persist` |
| `jods/persist/indexeddb` | +990 B | Save in IndexedDB | `persist` |
| `jods/persist/adapters` | +288 B | IndexedDB for `jods/persist`; there are more like it | `createIndexedDBStorage` |
| `jods/batch` | +901 B | Several writes, one update | `batch` |
| `jods/stream` | +2.33 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +468 B | Translations | `i18n` |
| `jods/zod` | +28 B | A short name for Zod | `j` |

`computed`, `json`, `onUpdate` and `diff` come from `jods`, like `store`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 6.23 kB |
| `store` + `jods/element` + `jods/h` | 6.48 kB |
| `store` + `jods/element` + `jods/html` | 9.14 kB |
| `store` + `jods/react` | 4.66 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 11.16 kB |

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
| `store` | 4.46 kB | 5 kB |
| `jods` | 6.24 kB | 6.8 kB |
| `jods/react` | 9.75 kB | 12 kB |
| `jods/preact` | 9.47 kB | 10 kB |
| `jods/react-router` | 12.51 kB | 15 kB |
| `jods/remix` | 12.49 kB | none |
| `jods/element` | 2.07 kB | 2.1 kB |
| `jods/html` | 3.19 kB | 3.2 kB |
| `jods/h` | 398 B | 500 B |
| `jods/list` | 554 B | 600 B |
| `jods/persist/local` | 1.17 kB | 1.17 kB |
| `jods/persist/session` | 769 B | 770 B |
| `jods/persist/indexeddb` | 1.21 kB | 1.21 kB |
| `jods/persist` | 4.56 kB | 5 kB |
| `jods/persist/adapters` | 1.52 kB | 3 kB |
| `jods/history` | 3.46 kB | 4 kB |
| `jods/batch` | 1.71 kB | 1.8 kB |
| `jods/sync` | 5.29 kB | 5.3 kB |
| `jods/stream` | 3.26 kB | 4 kB |
| `jods/i18n` | 624 B | 1 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 4.6.0, 2026-12-24). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
