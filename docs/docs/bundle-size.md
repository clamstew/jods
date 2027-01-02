---
title: Bundle Size
description: What your app pays for jods, feature by feature, and the size of every entry point
---

# 🪶 Bundle Size

## What does my app pay? {#adds}

A bundler takes only what you import. So start with `store`, and add what you use:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `store` | **2.52 kB** | Your state | `store` |
| `computed` | +452 B | Values that follow other values | `computed` |
| `json` | +835 B | A plain copy of the store | `json` |
| `jods/react` | +1.36 kB | React | `useJods` |
| `jods/preact` | +592 B | Preact | `useJods` |
| `jods/element` | +1.21 kB | Web Components | `JodsElement` |
| `jods/html` | +3.67 kB | HTML templates for them | `html` |
| `jods/history` | +2.11 kB | Undo and time travel | `history` |
| `jods/live` | +7.76 kB | Share with everybody, and save | `persist`, `sync` |

Your framework and Zod are not counted, because your app has them already.

Everything else:

| Feature | Adds (gzip) | For | You import |
| --- | ---: | --- | --- |
| `onUpdate` | +243 B | Run code after a change | `onUpdate` |
| `jods/diff` | +1.18 kB | What changed between two states | `diff` |
| `jods/html/hydrate` | +4.70 kB | Adopt matching server HTML | `html` |
| `jods/h` | +287 B | A smaller way to make elements | `h` |
| `jods/list` | +712 B | Lists that keep their rows | `reconcileList` |
| `jods/batch` | +120 B | When it returns, the page is drawn | `batch` |
| `jods/stream` | +1.60 kB | Events from a server into a store | `stream` |
| `jods/i18n` | +840 B | Translations | `i18n` |
| `jods/zod` | +28 B | A short name for Zod | `j` |

`computed`, `json` and `onUpdate` come from `jods`, like `store`. `diff` comes from `jods/diff`.

## Some whole apps {#apps}

Features share code, so together they can cost a little less than the sum.

| Your app uses | Total (gzip) |
| --- | ---: |
| `store` + `jods/element` | 3.73 kB |
| `store` + `jods/element` + `jods/h` | 4.00 kB |
| `store` + `jods/element` + `jods/html` | 7.34 kB |
| `store` + `jods/react` | 3.88 kB |
| `store` + `jods/element` + `jods/html` + `jods/live` + `jods/history` | 17.03 kB |
| `store` + `jods/react` + `jods/live` + `jods/history` | 13.63 kB |

## Is that small? {#compared}

It depends on what you compare. Zustand, Valtio and Preact Signals are smaller than jods. Redux Toolkit is bigger when you use it the usual way, with `configureStore` and `createSlice`. `configureStore` alone is 2.44 kB, which is smaller than jods. See [the sizes side by side](./benchmarks#size).

If size matters most:

- To save one or two values, `localStorage.setItem()` in an `onUpdate()` is smaller than `persist()` from `jods/live`.
- Use `jods/h` instead of `jods/html` for Web Components. You then keep the elements yourself. See [When to use which](./guides/web-components#when-to-use-which).
- For one small widget, you may not need jods. See [by hand](./guides/web-components#by-hand).

## Whole entries and limits {#whole-entries}

This part is for people who work on jods. It shows each entry with everything in it, and the `store` it brings along. **Do not add these numbers up:** the shared code would count several times.

CI fails when an entry goes over its limit in [`.size-limit.json`](https://github.com/clamstew/jods/blob/main/.size-limit.json).

| Entry | Everything in it (gzip) | Limit |
| --- | ---: | ---: |
| `store` | 2.52 kB | 2.53 kB |
| `jods` | 3.96 kB | 3.97 kB |
| `jods/react` | 5.18 kB | 5.19 kB |
| `jods/preact` | 4.56 kB | 4.57 kB |
| `jods/element` | 2.31 kB | 2.33 kB |
| `jods/html` | 3.82 kB | 3.83 kB |
| `jods/html/hydrate` | 4.88 kB | 4.88 kB |
| `jods/web` | 7.34 kB | 7.35 kB |
| `jods/h` | 424 B | 442 B |
| `jods/list` | 831 B | 840 B |
| `jods/history` | 3.18 kB | 3.19 kB |
| `jods/batch` | 982 B | 993 B |
| `jods/live` | 10.31 kB | 10.32 kB |
| `jods/live/server` | 9.06 kB | 9.08 kB |
| `jods/stream` | 2.67 kB | 2.68 kB |
| `jods/i18n` | 1.00 kB | 1020 B |
| `jods/diff` | 1.61 kB | 1.65 kB |
| `jods/zod` | 100 B | none |

`store` is the import `{ store }` from `jods`. `jods` is all of the main entry.

## How we measure {#how}

All sizes on this page come from one run (jods 6.2.7, 2027-01-02). [size-limit](https://github.com/ai/size-limit) bundles and minifies the import with esbuild, then compresses it with gzip. It takes off the 46 B of an empty bundle, the same for every library. Your bundler may give slightly different numbers.

To measure again, and to write the new numbers into the docs:

```bash
pnpm install
(cd docs && pnpm install) # has Redux Toolkit, for the comparison
node scripts/sizes/write.mjs
```

`node scripts/sizes/write.mjs --check` only tells what is out of date.
