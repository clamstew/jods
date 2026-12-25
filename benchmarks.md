# Benchmarks

> How fast is jods next to Preact, Lit, Valtio and Zustand?

- **On the page,** jods draws 1,000 rows in 44 ms, Lit in 39 ms and Preact in 35 ms. The rounds of one library differ by more than that. Preact and Lit are faster in small changes: jods takes up to 3.4 ms more than the fastest of them, and 7 ms more when every tenth row changes.
- **In the store,** jods is 4.6 times as fast as Valtio at copying, and 3 times at computed values. Valtio is up to 1.8 times as fast at plain changes. With 100 subscribers on one store, jods is the slowest of the four, and Valtio is about 12 times as fast.
- **Zustand and Preact signals** are faster still at plain changes. They do less: they do not follow what you change inside an object.
- **On size,** jods is the biggest of these. The table below needs 9.5 kB of code with jods, and 6 to 9 kB with Preact or Lit.

You will not see most of these differences. A screen shows a new picture every 16.7 ms. Changing, selecting, swapping or removing a row takes less than half of that in every library.

## On the page {#page}

The same table with 1,000 rows, in Chrome. Milliseconds from the change until the browser has placed everything. **Lower is better.**

|  | jods | Preact | Preact, `memo` rows | Preact with signals | Lit | jods, one element per row | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 44 | 35 | 38 | 38 | 39 | 49 | 35 |
| Add 1,000 more | 58 | 50 | 52 | 61 | 54 | 77 | 56 |
| Change the text in one row | 6.0 | 4.9 | 3.2 | 2.6 | 3.3 | 3.4 | 2.7 |
| Change every tenth row | 22 | 19 | 18 | 15 | 15 | 18 | 17 |
| Select a row | 3.3 | 2.5 | 0.9 | 1.0 | 1.9 | 2.9 | 0.3 |
| Swap rows 2 and 999 | 6.7 | 5.4 | 4.5 | 5.2 | 5.8 | 6.9 | 3.8 |
| Turn the order around | 38 | 35 | 37 | 36 | 46 | 49 | 42 |
| Remove a row | 7.1 | 4.5 | 3.9 | 3.8 | 5.6 | 5.9 | 3.5 |
| Code to load, gzipped | 9.5 kB | 5.8 kB | 7.3 kB | 8.6 kB | 7.1 kB | 9.6 kB | 0.6 kB |

"By hand" uses no library, only what the browser has.

**Where jods is slower:** when one row changes, jods runs the code of all rows again, and writes only what changed. Plain Preact does the same. With `memo` or signals, Preact runs only the row that changed, or even less. Lit goes through all rows too, but is quicker at it.

**One element per row** does that in jods. It makes changing a row faster, but drawing rows takes 12% longer, and adding rows 33%.

## In the store {#store}

Only the state, without a page, in Node. Times per second. **Higher is better.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Create a store | 290,000 | 3,000 | **450,000** | **440,000** |
| Create a store and read everything in it | 9,200 | 2,800 | **200,000** | **200,000** |
| Change a value | 2.4 million | 4.3 million | **10 million** | **13 million** |
| Change a value four levels deep | 1.4 million | 2.2 million | **7.5 million** | **7.7 million** |
| Change a value 1,000 times in a batch | 6,000 | 4,400 | 9,800 | **34,000** |
| Change a value and copy the store | **1.3 million** | 290,000 | – | – |
| Change a value and read a computed one | 2.2 million | 700,000 | – | **29 million** |
| Change a value with 100 subscribers | 30,000 | 350,000 | **1.6 million** | 300,000 |

- **Valtio** is the closest relative: you change values directly in both, also deep inside.
- **Zustand and Preact signals** keep plain objects here. You replace what changed, copying each level on the way. Preact signals can also hold one signal per value, which would be faster still.
- **Creating:** jods prepares the values inside when you first read them, and Valtio prepares all of them at once. So the second line is the fairer one. There, Zustand and Preact signals are about 20 times as fast as jods.
- **Copying** is `json()` in jods and `snapshot()` in Valtio. The other two do not need it: their state is replaced, never changed, so it already is a copy.
- **Computed values** in Valtio come from its extra package `valtio-reactive`. Zustand has none.
- **Subscribers** are told at once in every library. For Valtio we had to ask for that: normally it tells them a moment later, once for all changes. The batch test uses that normal way. Zustand has no batch and tells them 1,000 times.
- **With 100 subscribers,** Zustand, Valtio and Preact signals are much faster. jods does more for each call: it notes again what each subscriber reads, so that later it calls only those a change is for. Valtio and Zustand only call each function, and Preact signals only notes that the signal was read. One change with 100 subscribers takes jods about 0.034 ms.

## jods over time {#versions}

| | 3.4 | 4.0 | 4.4 | 4.8 |
| --- | ---: | ---: | ---: | ---: |
| Draw 1,000 rows (ms) | 48 | 47 | 38 | 44 |
| Add 1,000 more (ms) | 67 | 56 | 57 | 58 |
| Change the text in one row (ms) | 7.4 | 6.2 | 6.0 | 6.0 |
| Swap rows 2 and 999 (ms) | 6.9 | 45 | 7.1 | 6.7 |
| Turn the order around (ms) | 39 | 43 | 46 | 38 |
| Remove a row (ms) | 22 | 6.9 | 6.7 | 7.1 |
| Create a store and read everything in it (per second) | 14,000 | 9,200 | 9,500 | 9,200 |
| Change a value (per second) | 1.6 million | 2.3 million | 2.3 million | 2.4 million |
| Change a value four levels deep (per second) | 690,000 | 1.5 million | 1.5 million | 1.4 million |
| Change a value and copy the store (per second) | 1.7 million | 1.6 million | 1.5 million | 1.3 million |
| Change a value and read a computed one (per second) | 2.9 million | 2.4 million | 2.3 million | 2.2 million |

Since 3.4, jods removes a row in less than a third of the time, changes deep values twice as fast, and makes plain changes 1.5 times as fast. Swapping was slow in 4.0, and 4.3.1 fixed that. Creating a store and reading everything in it is a third slower than in 3.4. Copying and computed values are 20 to 25% slower.

In 3.4, swapping rows and turning the order around only changed the text inside the rows. Since 4.0, the rows themselves move. So these two lines do not compare the same work.

**Changing a value and copying the store is about 13% slower than in 4.4,** and drawing 1,000 rows takes 44 ms instead of 38. The rounds of one version differ by more than that, so this and the other differences between the two can be chance.

## Size {#size}

What you import to make a store the usual way (2026-12-25), minified and gzipped with [size-limit](https://github.com/ai/size-limit). For Redux Toolkit that is `configureStore` with `createSlice`. `node scripts/sizes/write.mjs` measures again and updates this table.

| Library | Version | Import | Gzipped |
| --- | --- | --- | ---: |
| jods | 4.10.0 | `{ store }` | 4.48 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1.60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8.98 kB |

**Takeaway:** jods is bigger than Zustand, Valtio and Preact Signals, and smaller than Redux Toolkit as it is usually used. `configureStore` alone is 2.44 kB, which is smaller than jods. Most of `store` is the code that follows nested objects and arrays, and tells only the readers of what changed. Valtio follows nested objects too, in much less code.

[Bundle Size](https://jods.run/bundle-size.md) shows what each jods feature adds.

## How we measured {#method}

| | |
| --- | --- |
| Date | 2026-12-25 |
| Versions | jods `4.8.0`, `4.4.0`, `4.0.1` and `3.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | A cloud server with 4 cores at 2.3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Every number is the middle one of 15 rounds, each in a new order. After each change on the page, a check makes sure the result is right.
- Everything comes from npm, in the version that people install. Only Valtio is held at 2.x: npm already gives an alpha of version 3, and `valtio-reactive` does not run with it.
- The numbers move from round to round: the highest value is often almost twice the lowest. Take differences of less than a third as equal. The machine was quieter than last time, so do not compare these numbers with an older version of this page. The lowest and highest values are in [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- The row with 100 subscribers was wrong until December 25, 2026. Our test added the same function 100 times, and jods and Zustand keep a function only once, so they had much less to do. Now each library gets 100 different functions.
- We wrote these tests ourselves. If one is unfair to a library, [tell us](https://github.com/clamstew/jods/issues).

Run them yourself, in about 20 minutes. You need Google Chrome, or set `CHROME` to the path of a Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 15
```

For what each library is good at, see the [Comparison](https://jods.run/comparison.md).
