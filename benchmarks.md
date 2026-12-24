# Benchmarks

> How fast is jods next to Preact, Lit, Valtio and Zustand?

- **On the page,** jods draws and adds 1,000 rows as fast as Preact and Lit. Small changes take up to 3 ms more than in the fastest version of Preact.
- **In the store,** jods is 3 to 5 times as fast as Valtio at copying, at computed values and with many subscribers. Valtio is up to twice as fast at plain changes.
- **Zustand and Preact signals** are faster still at plain changes. They do less: they do not follow what you change inside an object.
- **On size,** jods is the biggest of these. The table below needs 10 kB of code with jods, and 6 to 9 kB with Preact or Lit.

You will not see most of these differences. A screen shows a new picture every 16.7 ms. Changing, selecting, swapping or removing a row takes less than half of that in every library.

## On the page {#page}

The same table with 1,000 rows, in Chrome. Milliseconds from the change until the browser has placed everything. **Lower is better.**

|  | jods | Preact | Preact, `memo` rows | Preact with signals | Lit | jods, one element per row | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 34 | 32 | 35 | 38 | 34 | 45 | 34 |
| Add 1,000 more | 48 | 48 | 50 | 52 | 50 | 63 | 50 |
| Change the text in one row | 4.2 | 4.1 | 3.0 | 2.2 | 2.4 | 2.5 | 2.1 |
| Change every tenth row | 15 | 17 | 14 | 14 | 14 | 14 | 16 |
| Select a row | 2.5 | 2.1 | 0.7 | 0.8 | 1.5 | 2.2 | 0.2 |
| Swap rows 2 and 999 | 6.1 | 4.6 | 3.5 | 3.9 | 4.6 | 4.9 | 2.7 |
| Turn the order around | 35 | 35 | 34 | 37 | 39 | 39 | 39 |
| Remove a row | 5.5 | 4.7 | 2.9 | 3.4 | 4.7 | 5.5 | 2.8 |
| Code to load, gzipped | 10 kB | 5.8 kB | 7.3 kB | 8.6 kB | 7.1 kB | 10 kB | 0.6 kB |

"By hand" uses no library, only what the browser has.

**Where jods is slower:** when one row changes, jods runs the code of all rows again, and writes only what changed. Plain Preact does the same. With `memo` or signals, Preact runs only the row that changed, or even less. Lit goes through all rows too, but is quicker at it.

**One element per row** does that in jods. It makes changing a row faster, but drawing all rows slower.

## In the store {#store}

Only the state, without a page, in Node. Times per second. **Higher is better.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Create a store | 300,000 | 3,500 | **440,000** | **470,000** |
| Create a store and read everything in it | 9,800 | 3,100 | **200,000** | **210,000** |
| Change a value | 2.2 million | 4.3 million | 9.9 million | **15 million** |
| Change a value four levels deep | 1.4 million | 2.2 million | **7.9 million** | **8.0 million** |
| Change a value 1,000 times in a batch | 6,900 | 4,400 | 9,400 | **33,000** |
| Change a value and copy the store | **1.6 million** | 300,000 | – | – |
| Change a value and read a computed one | 2.4 million | 720,000 | – | **30 million** |
| Change a value with 100 subscribers | 1.7 million | 360,000 | **9.8 million** | 380,000 |

- **Valtio** is the closest relative: you change values directly in both, also deep inside.
- **Zustand and Preact signals** keep plain objects here. You replace what changed, copying each level on the way. Preact signals can also hold one signal per value, which would be faster still.
- **Creating:** jods prepares the values inside when you first read them, and Valtio prepares all of them at once. So the second line is the fairer one.
- **Copying** is `json()` in jods and `snapshot()` in Valtio. The other two do not need it: their state is replaced, never changed, so it already is a copy.
- **Computed values** in Valtio come from its extra package `valtio-reactive`. Zustand has none.
- **Subscribers** are told at once in every library. For Valtio we had to ask for that: normally it tells them a moment later, once for all changes. The batch test uses that normal way. Zustand has no batch and tells them 1,000 times.

## jods over time {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Draw 1,000 rows (ms) | 54 | 38 | 34 |
| Add 1,000 more (ms) | 73 | 59 | 48 |
| Change the text in one row (ms) | 5.5 | 4.7 | 4.2 |
| Swap rows 2 and 999 (ms) | 6.3 | 36 | 6.1 |
| Turn the order around (ms) | 25 | 34 | 35 |
| Remove a row (ms) | 21 | 5.9 | 5.5 |
| Create a store and read everything in it (per second) | 16,000 | 9,500 | 9,800 |
| Change a value (per second) | 1.9 million | 2.6 million | 2.2 million |
| Change a value four levels deep (per second) | 790,000 | 1.4 million | 1.4 million |
| Change a value and copy the store (per second) | 1.7 million | 1.6 million | 1.6 million |
| Change a value and read a computed one (per second) | 2.8 million | 2.4 million | 2.4 million |

Since 3.4, jods draws 1,000 rows faster, removes a row in a quarter of the time, and changes deep values almost twice as fast. Swapping was slow in 4.0, and 4.3.1 fixed that. Turning the whole order around became slower, and so did reading a whole new store for the first time. The other differences are too small to count.

## Size {#size}

What you import to make a store the usual way (2026-12-24), minified and gzipped with [size-limit](https://github.com/ai/size-limit). For Redux Toolkit that is `configureStore` with `createSlice`. `node scripts/sizes/write.mjs` measures again and updates this table.

| Library | Version | Import | Gzipped |
| --- | --- | --- | ---: |
| jods | 4.5.0 | `{ store }` | 4.95 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1.60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8.98 kB |

**Takeaway:** jods is bigger than Zustand, Valtio and Preact Signals, and smaller than Redux Toolkit as it is usually used. `configureStore` alone is 2.44 kB, which is smaller than jods. Most of `store` is the code that follows nested objects and arrays, and tells only the readers of what changed. Valtio follows nested objects too, in much less code.

[Bundle Size](https://jods.run/bundle-size.md) shows what each jods feature adds.

## How we measured {#method}

| | |
| --- | --- |
| Date | 2026-12-24 |
| Versions | jods `4.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | A cloud server with 4 cores at 2.3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Every number is the middle one of 7 rounds, each in a new order. After each change on the page, a check makes sure the result is right.
- Everything comes from npm, in the version that people install.
- The numbers move from round to round. Take differences of less than a third as equal. The lowest and highest values are in [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- We wrote these tests ourselves. If one is unfair to a library, [tell us](https://github.com/clamstew/jods/issues).

Run them yourself, in about 10 minutes. You need Google Chrome, or set `CHROME` to the path of a Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

For what each library is good at, see the [Comparison](https://jods.run/comparison.md).
