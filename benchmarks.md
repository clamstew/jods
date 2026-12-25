# Benchmarks

> How fast is jods next to Preact, Lit, Valtio and Zustand?

- **On the page,** jods draws 1,000 rows in 42 ms, and Preact and Lit in 38 ms. We count that as equal. Small changes take up to 3 ms more than in the fastest version of Preact, and changing every tenth row takes 7 ms more.
- **In the store,** jods is 2.5 to 4 times as fast as Valtio at copying and at computed values. Valtio is up to 1.5 times as fast at plain changes. With 100 subscribers on one store, jods is the slowest of the four, and Valtio is about 10 times as fast.
- **Zustand and Preact signals** are faster still at plain changes. They do less: they do not follow what you change inside an object.
- **On size,** jods is the biggest of these. The table below needs 9.5 kB of code with jods, and 6 to 9 kB with Preact or Lit.

You will not see most of these differences. A screen shows a new picture every 16.7 ms. Changing, selecting, swapping or removing a row takes less than half of that in every library.

## On the page {#page}

The same table with 1,000 rows, in Chrome. Milliseconds from the change until the browser has placed everything. **Lower is better.**

|  | jods | Preact | Preact, `memo` rows | Preact with signals | Lit | jods, one element per row | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 42 | 38 | 37 | 37 | 38 | 48 | 38 |
| Add 1,000 more | 60 | 54 | 59 | 50 | 63 | 77 | 55 |
| Change the text in one row | 5.7 | 4.7 | 3.3 | 2.8 | 3.1 | 3.4 | 2.6 |
| Change every tenth row | 23 | 17 | 16 | 18 | 19 | 16 | 14 |
| Select a row | 3.1 | 2.6 | 0.9 | 0.9 | 1.8 | 3.1 | 0.3 |
| Swap rows 2 and 999 | 7.2 | 5.3 | 4.5 | 4.4 | 5.5 | 6.9 | 3.7 |
| Turn the order around | 36 | 33 | 40 | 34 | 36 | 44 | 40 |
| Remove a row | 6.8 | 4.6 | 4.1 | 3.9 | 5.5 | 6.0 | 3.1 |
| Code to load, gzipped | 9.5 kB | 5.8 kB | 7.3 kB | 8.6 kB | 7.1 kB | 9.6 kB | 0.6 kB |

"By hand" uses no library, only what the browser has.

**Where jods is slower:** when one row changes, jods runs the code of all rows again, and writes only what changed. Plain Preact does the same. With `memo` or signals, Preact runs only the row that changed, or even less. Lit goes through all rows too, but is quicker at it.

**One element per row** does that in jods. It makes changing a row faster, but drawing and adding rows takes 15 to 30% longer.

## In the store {#store}

Only the state, without a page, in Node. Times per second. **Higher is better.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Create a store | 260,000 | 2,900 | **380,000** | **410,000** |
| Create a store and read everything in it | 8,200 | 2,400 | **160,000** | **140,000** |
| Change a value | 1.9 million | 2.7 million | **8.6 million** | **9.8 million** |
| Change a value four levels deep | 1.3 million | 1.4 million | **5.7 million** | **5.1 million** |
| Change a value 1,000 times in a batch | 4,500 | 3,400 | 9,500 | **25,000** |
| Change a value and copy the store | **770,000** | 200,000 | – | – |
| Change a value and read a computed one | 1.5 million | 560,000 | – | **22 million** |
| Change a value with 100 subscribers | 29,000 | 280,000 | **960,000** | 180,000 |

- **Valtio** is the closest relative: you change values directly in both, also deep inside.
- **Zustand and Preact signals** keep plain objects here. You replace what changed, copying each level on the way. Preact signals can also hold one signal per value, which would be faster still.
- **Creating:** jods prepares the values inside when you first read them, and Valtio prepares all of them at once. So the second line is the fairer one.
- **Copying** is `json()` in jods and `snapshot()` in Valtio. The other two do not need it: their state is replaced, never changed, so it already is a copy.
- **Computed values** in Valtio come from its extra package `valtio-reactive`. Zustand has none.
- **Subscribers** are told at once in every library. For Valtio we had to ask for that: normally it tells them a moment later, once for all changes. The batch test uses that normal way. Zustand has no batch and tells them 1,000 times.
- **With 100 subscribers,** Zustand, Valtio and Preact signals are much faster. jods does more for each call: it notes again what each subscriber reads, so that later it calls only those a change is for. Valtio and Zustand only call each function, and Preact signals only notes that the signal was read. One change with 100 subscribers takes jods about 0.035 ms.

## jods over time {#versions}

| | 3.4 | 4.0 | 4.4 | 4.7 |
| --- | ---: | ---: | ---: | ---: |
| Draw 1,000 rows (ms) | 51 | 43 | 36 | 42 |
| Add 1,000 more (ms) | 75 | 60 | 54 | 60 |
| Change the text in one row (ms) | 7.0 | 5.6 | 5.1 | 5.7 |
| Swap rows 2 and 999 (ms) | 7.2 | 41 | 6.7 | 7.2 |
| Turn the order around (ms) | 31 | 41 | 42 | 36 |
| Remove a row (ms) | 24 | 6.6 | 6.4 | 6.8 |
| Create a store and read everything in it (per second) | 10,000 | 7,700 | 7,100 | 8,200 |
| Change a value (per second) | 1.4 million | 2.1 million | 2.1 million | 1.9 million |
| Change a value four levels deep (per second) | 470,000 | 1.1 million | 970,000 | 1.3 million |
| Change a value and copy the store (per second) | 1.1 million | 980,000 | 1.3 million | 770,000 |
| Change a value and read a computed one (per second) | 2.0 million | 1.6 million | 1.6 million | 1.5 million |

Since 3.4, jods removes a row in less than a third of the time, and changes deep values more than twice as fast. Swapping was slow in 4.0, and 4.3.1 fixed that. A plain change is a little over a third faster. Changing a value and then copying the store, or reading a computed one, became slower.

In 3.4, swapping rows and turning the order around only changed the text inside the rows. Since 4.0, the rows themselves move. So these two lines do not compare the same work.

**Changing a value and copying the store was slower in 4.7.0 than in 4.4,** and that was not chance. [4.7.1 fixed it](https://github.com/clamstew/jods/issues/478). Drawing 1,000 rows took 42 ms with 4.7 and 36 ms with 4.4, but the rounds of one version differ by more than that. The same is true for the other differences between these two.

## Size {#size}

What you import to make a store the usual way (2026-12-25), minified and gzipped with [size-limit](https://github.com/ai/size-limit). For Redux Toolkit that is `configureStore` with `createSlice`. `node scripts/sizes/write.mjs` measures again and updates this table.

| Library | Version | Import | Gzipped |
| --- | --- | --- | ---: |
| jods | 4.7.1 | `{ store }` | 4.48 kB |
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
| Versions | jods `4.7.0`, `4.4.0`, `4.0.1` and `3.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | A cloud server with 4 cores at 2.3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Every number is the middle one of 21 rounds, each in a new order. After each change on the page, a check makes sure the result is right.
- Everything comes from npm, in the version that people install. Only Valtio is held at 2.x: npm already gives an alpha of version 3, and `valtio-reactive` does not run with it.
- The numbers move from round to round, and on this day they moved a lot: the highest value is often about twice the lowest. Take differences of less than a third as equal. The lowest and highest values are in [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- The row with 100 subscribers was wrong until December 25, 2026. Our test added the same function 100 times, and jods and Zustand keep a function only once, so they had much less to do. Now each library gets 100 different functions, and the test checks that all of them are called. We measured this row again on its own, while other programs were running on the machine.
- We wrote these tests ourselves. If one is unfair to a library, [tell us](https://github.com/clamstew/jods/issues).

Run them yourself, in about 30 minutes. You need Google Chrome, or set `CHROME` to the path of a Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 21
```

For what each library is good at, see the [Comparison](https://jods.run/comparison.md).
