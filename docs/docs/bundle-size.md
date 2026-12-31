---
title: Bundle Size
description: What your app pays for jods, feature by feature, and the size of every entry point
---

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **2.18 kB** | Your state | `store` |
| `computed` | +410 B | Values that follow other values | `computed` |
| `json` | +817 B | A plain copy of the store | `json` |
| `jods/react` | +1.27 kB | React | `useJods` |
| `jods/preact` | +539 B | Preact | `useJods` |
| `jods/element` | +1.17 kB | Web Components | `JodsElement` |
| `jods/html` | +3.07 kB | HTML templates for them | `html` |
| `jods/history` | +1.81 kB | Undo and time travel | `history` |
| `jods/persist` | +1.71 kB | Save on this device | `persist` |
| `jods/live` | +6.88 kB | Share with everybody, and save | `persist`, `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +187 B | Run code after a change | `onUpdate` |
| `jods/diff` | +1.21 kB | What changed between two states | `diff` |
| `jods/html/hydrate` | +4.02 kB | Adopt matching server HTML | `html` |
| `jods/h` | +290 B | A smaller way to make elements | `h` |
| `jods/list` | +464 B | Lists that keep their rows | `reconcileList` |
| `jods/batch` | +119 B | When it returns, the page is drawn | `batch` |
| `jods/stream` | +1.61 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +493 B | Translations | `i18n` |
| `jods/zod` | +30 B | A short name for Zod | `j` |

`computed`, `json` and `onUpdate` come from `jods`, like `store`. `diff` comes from `jods/diff`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3.36 kB |
| `store` + `jods/element` + `jods/h` | 3.62 kB |
| `store` + `jods/element` + `jods/html` | 6.37 kB |
| `store` + `jods/react` | 3.45 kB |
| `store` + `jods/element` + `jods/html` + `jods/persist` + `jods/history` | 9.62 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 14.89 kB |
| `store` + `jods/react` + `jods/persist` + `jods/history` | 6.79 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 12.03 kB |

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
| `store` | 2.18 kB | 2.19 kB |
| `jods` | 3.54 kB | 3.55 kB |
| `jods/react` | 4.73 kB | 4.74 kB |
| `jods/preact` | 4.07 kB | 4.08 kB |
| `jods/element` | 2.13 kB | 2.14 kB |
| `jods/html` | 3.20 kB | 3.21 kB |
| `jods/html/hydrate` | 4.16 kB | 4.16 kB |
| `jods/web` | 6.37 kB | 6.37 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 584 B | 600 B |
| `jods/history` | 2.87 kB | 2.87 kB |
| `jods/batch` | 856 B | 871 B |
| `jods/persist` | 3.93 kB | 3.94 kB |
| `jods/live` | 9.10 kB | 9.1 kB |
| `jods/live/server` | 8.53 kB | 8.53 kB |
| `jods/stream` | 2.55 kB | 2.58 kB |
| `jods/i18n` | 624 B | 645 B |
| `jods/diff` | 1.64 kB | 1.65 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 6.2.3, 2026-12-31). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
