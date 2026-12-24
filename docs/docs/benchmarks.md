---
sidebar_position: 3
---

# Benchmarks

How fast is jods next to Preact, Lit, Valtio and Zustand?

- **On the page,** jods draws 1,000 rows about as fast as Preact. Small changes take a few milliseconds more.
- **In the store,** jods is much faster than Valtio at creating stores and at copying them. Valtio is faster at plain changes.
- **Zustand and Preact signals** are faster still at plain changes. They do less: they do not follow what you change inside an object.
- **On size,** jods is bigger than all of them except Redux Toolkit. [See below](#size).

Most apps never notice these differences. A screen shows a new picture every 16.7 ms, and the small changes below take less than half of that in every library.

## On the page {#page}

The same table with 1,000 rows, in Chrome. Milliseconds from the change until the browser has placed everything. **Lower is better.**

|  | jods | Preact | Lit | Preact + signals | jods, one element per row | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 37 | 37 | 40 | 37 | 50 | 33 |
| Add 1,000 more | 69 | 49 | 55 | 70 | 70 | 54 |
| Change the text in one row | 6.3 | 4.7 | 3.2 | 2.5 | 3.5 | 2.6 |
| Change every tenth row | 23 | 15 | 19 | 17 | 19 | 17 |
| Select a row | 3.1 | 2.4 | 1.9 | 6.2 | 3.2 | 0.3 |
| Swap rows 2 and 999 | 7.3 | 5.0 | 5.4 | 4.4 | 6.7 | 3.3 |
| Turn the order around | 42 | 35 | 35 | 48 | 47 | 47 |
| Remove a row | 7.2 | 4.8 | 5.3 | 3.7 | 6.2 | 3.4 |

"By hand" uses no library, only `document.createElement` and friends. It is the floor.

**Where jods is slower:** adding rows to a long list takes about 40% longer than in Preact, and a small change takes 1 to 3 ms more.

**One element per row** helps when single rows change often: only that row draws again. Creating the rows takes longer, though.

## In the store {#store}

Only the state, without a page, in Node. Times per second. **Higher is better.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Create a store | 210,000 | 2,400 | **300,000** | 270,000 |
| Change a value | 1.9 million | 2.8 million | 6.0 million | **9.4 million** |
| Change a value four levels deep | 1.2 million | 1.5 million | 4.5 million | **6.6 million** |
| Change a value 1,000 times in a batch | 4,500 | 2,700 | 5,900 | **30,000** |
| Change a value and copy the store | **970,000** | 220,000 | 35,000 | 45,000 |
| Change a value and read a computed one | 1.7 million | 540,000 | – | **18 million** |
| Change a value with 100 subscribers | 1.1 million | 260,000 | **7.4 million** | 280,000 |

- **Valtio** is the closest relative: you change values directly in both, also deep inside.
- **Zustand and Preact signals** keep plain objects here. You replace what changed, copying each level on the way. Preact signals can also hold one signal per value, which would be faster still.
- **Copying** is `json()` in jods and `snapshot()` in Valtio. The other two have none, so they use `structuredClone()`.
- **Computed values** in Valtio come from its extra package `valtio-reactive`. Zustand has none.
- **Subscribers** are told at once in every library. In the batch test, Valtio tells them once at the end, which is its default. Zustand has no batch and tells them 1,000 times.

## jods over time {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Draw 1,000 rows (ms) | 57 | 39 | 37 |
| Change the text in one row (ms) | 7.3 | 5.4 | 6.3 |
| Swap rows 2 and 999 (ms) | 7.3 | 37 | 7.3 |
| Remove a row (ms) | 21 | 6.5 | 7.2 |
| Create a store (per second) | 180,000 | 200,000 | 210,000 |
| Change a value (per second) | 1.1 million | 1.7 million | 1.9 million |
| Change a value four levels deep (per second) | 570,000 | 880,000 | 1.2 million |
| Change a value and copy the store (per second) | 1.2 million | 670,000 | 970,000 |
| Change a value and read a computed one (per second) | 2.0 million | 1.4 million | 1.7 million |

4.0 made 1,000 rows quicker to draw and a row quicker to remove, but slower to swap. 4.3.1 fixed the swap. Changes in the store became faster with each version.

## Size {#size}

What you import to make a store the usual way (2026-12-24), minified and gzipped with [size-limit](https://github.com/ai/size-limit). For Redux Toolkit that is `configureStore` with `createSlice`. `node scripts/sizes/write.mjs` measures again and updates this table.

| Library | Version | Import | Gzipped |
| --- | --- | --- | ---: |
| jods | 4.4.0 | `{ store }` | 4.95 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1.60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8.98 kB |

**Takeaway:** jods is bigger than Zustand, Valtio and Preact Signals, and smaller than Redux Toolkit as it is usually used. `configureStore` alone is 2.44 kB, which is smaller than jods. Most of `store` is the code that follows nested objects and arrays, and tells only the readers of what changed. Valtio follows nested objects too, in much less code.

[Bundle Size](./bundle-size) shows what each jods feature adds.

## How we measured {#method}

| | |
| --- | --- |
| Date | 2026-12-24 |
| Versions | jods `4.4.0`, Preact `11.3.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | A cloud server with 4 cores at 2.3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Every number is the middle one of 7 rounds, each in a new order. After each change on the page, a check makes sure the result is right.
- Everything comes from npm, in the version that people install.
- The numbers move from round to round. Take differences of less than a third as equal. The lowest and highest values are in [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- We wrote these tests ourselves. If one is unfair to a library, [tell us](https://github.com/clamstew/jods/issues).

Run them yourself, in about 7 minutes:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

For what each library is good at, see the [Comparison](./comparison).
