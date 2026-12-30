---
title: Bundle Size
description: What your app pays for jods, feature by feature, and the size of every entry point
---

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **1.88 kB** | Your state | `store` |
| `computed` | +404 B | Values that follow other values | `computed` |
| `json` | +801 B | A plain copy of the store | `json` |
| `jods/react` | +1.17 kB | React | `useJods` |
| `jods/preact` | +517 B | Preact | `useJods` |
| `jods/element` | +1.18 kB | Web Components | `JodsElement` |
| `jods/html` | +2.93 kB | HTML templates for them | `html` |
| `jods/history` | +1.60 kB | Undo and time travel | `history` |
| `jods/persist` | +1.39 kB | Save on this device | `persist` |
| `jods/live` | +6.47 kB | Share with everybody, and save | `persist`, `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +189 B | Run code after a change | `onUpdate` |
| `diff` | +1.16 kB | What changed between two copies | `diff` |
| `jods/diff` | +1.19 kB | The same `diff`, as its own entry | `diff` |
| `jods/html/hydrate` | +3.74 kB | Adopt matching server HTML | `html` |
| `jods/h` | +287 B | A smaller way to make elements | `h` |
| `jods/list` | +461 B | Lists that keep their rows | `reconcileList` |
| `jods/batch` | +108 B | Several writes, one update | `batch` |
| `jods/stream` | +1.59 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +484 B | Translations | `i18n` |
| `jods/zod` | +27 B | A short name for Zod | `j` |

`computed`, `json` and `onUpdate` come from `jods`, like `store`. `diff` comes from `jods/diff`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3.06 kB |
| `store` + `jods/element` + `jods/h` | 3.32 kB |
| `store` + `jods/element` + `jods/html` | 5.92 kB |
| `store` + `jods/react` | 3.04 kB |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 8.64 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 13.79 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 5.92 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 10.98 kB |

## Is that small? {#compared}

It depends on what you compare. Zustand, Valtio and Preact Signals are smaller than jods. Redux Toolkit is bigger when you use it the usual way, with `configureStore` and `createSlice`. `configureStore` alone is 2.44 kB, which is smaller than jods. See [the sizes side by side](./benchmarks#size).

If size matters most:

- If a store is only for this device, take `persist()` from `jods/persist`. The one from `jods/live` brings what sharing needs. To save one or two values, `localStorage.setItem()` in an `onUpdate()` is smaller.
- Use `jods/h` instead of `jods/html` for Web Components. You then keep the elements yourself. See [When to use which](./guides/web-components#when-to-use-which).
- For one small widget, you may not need jods. See [by hand](./guides/web-components#by-hand).

## Whole entries and limits {#whole-entries}

This part is for people who work on jods. It shows each entry with everything in it, and the `store` it brings along. **Do not add these numbers up:** the shared code would count several times.

CI fails when an entry goes over its limit in [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entry | Everything in it (gzip) | Limit |
| --- | ---: | ---: |
| `store` | 1.88 kB | 1.92 kB |
| `jods` | 3.22 kB | 3.29 kB |
| `jods/react` | 4.38 kB | 4.47 kB |
| `jods/preact` | 3.74 kB | 3.82 kB |
| `jods/element` | 2.14 kB | 2.14 kB |
| `jods/html` | 3.05 kB | 3.12 kB |
| `jods/html/hydrate` | 3.87 kB | 3.98 kB |
| `jods/web` | 5.91 kB | 5.99 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 584 B | 600 B |
| `jods/history` | 2.61 kB | 2.65 kB |
| `jods/batch` | 849 B | 871 B |
| `jods/persist` | 3.29 kB | 3.35 kB |
| `jods/live` | 8.39 kB | 8.52 kB |
| `jods/live/server` | 7.44 kB | 7.56 kB |
| `jods/stream` | 2.53 kB | 2.58 kB |
| `jods/i18n` | 624 B | 645 B |
| `jods/diff` | 1.75 kB | 1.76 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 6.2.2, 2026-12-30). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
