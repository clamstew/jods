---
sidebar_position: 3
---

# Benchmarks

How fast is jods next to Preact, Lit, Valtio and Zustand?

- **On the page,** jods draws 1,000 rows in 36 ms, Preact in 37 ms and Lit in 36 ms. By hand takes 34 ms. In small changes, jods takes at most 0.9 ms more than the fastest of the others. When every tenth row changes it takes 1 ms more, and adding 1,000 rows 2 ms more. Turning the order around takes 38 ms with jods, and 36 ms with Preact `memo`, Preact signals and Lit.
- **In the store,** measured on 2027-01-01 against jods 6.2.6, 7.0 is faster at creating a store, at a batch, at copying, at computed values, and with 100 subscribers. Creating a store and reading everything in it is about the same in the two versions, within the noise from one run to the next. It is slower at a plain write and at a deep write in `bench/store.mjs`: 3.06 million to 2.49 million, and 1.38 million to 1.23 million. In a separate `pnpm bench:runtime` run, a shallow write went from 1.31 million to 1.44 million, a deep write from 727,000 to 770,000, and fan-out from 66,000 to 213,000. `store()` went from 150,000 to 148,000. The Valtio, Zustand and Preact signals columns in the store table are still the earlier measurement.
- **Zustand and Preact signals** are faster still at plain changes. They do less: they do not follow what you change inside an object.
- **On size and memory,** the table below needs 7.48 kB of code with jods. Preact and signals need 8.56 kB. Plain Preact needs 5.84 kB and Lit 7.07 kB. While it is open, jods takes 0.7 MB and Lit 0.8 MB, the least memory of the libraries.

You will not see most of these differences. A screen shows a new picture every 16.7 ms. Changing, selecting, swapping or removing a row takes less than half of that in every library.

## On the page {#page}

The same table with 1,000 rows, in Chrome. Milliseconds from the change until the browser has placed everything. **Lower is better.**

Measured on 2027-01-01 with `bench/run.mjs` on `claude/seven` at `e579cf771`, in Chrome 157.0.8103.78, on Linux x64 with 8 vCPU, Node 24.24.0. This run used 2 times 7 rounds, not 15. The numbers are the medians.

|  | jods | Preact | Preact, `memo` rows | Preact with signals | Lit | jods, one element per row | By hand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 36 | 37 | 39 | 40 | 36 | 40 | 34 |
| Add 1,000 more | 53 | 52 | 51 | 54 | 56 | 65 | 49 |
| Change the text in one row | 2.6 | 3.4 | 2.3 | 1.7 | 2.1 | 2.0 | 2.0 |
| Change every tenth row | 14 | 13 | 13 | 13 | 13 | 13 | 12 |
| Select a row | 0.9 | 2.0 | 0.6 | 0.5 | 0.9 | 0.7 | 0.2 |
| Swap rows 2 and 999 | 3.2 | 4.0 | 3.1 | 3.6 | 3.7 | 3.0 | 2.7 |
| Turn the order around | 38 | 37 | 36 | 36 | 36 | 39 | 38 |
| Remove a row | 3.2 | 3.8 | 2.9 | 3.1 | 4.1 | 3.5 | 2.6 |
| JavaScript memory with 1,000 rows | 0.7 MB | 1.3 MB | 1.9 MB | 4.0 MB | 0.8 MB | 1.2 MB | 0.2 MB |
| Code to load, gzipped | 7.48 kB | 5.84 kB | 7.26 kB | 8.56 kB | 7.07 kB | 7.53 kB | 571 B |

"By hand" uses no library, only what the browser has.

**Where others are faster:** when one row changes, jods runs the code of all rows again, and writes only what changed. Plain Preact does the same. With `memo` or signals, Preact runs only the row that changed, or even less. Lit goes through all rows too, but is quicker at it. jods is also slower when every tenth row changes, when 1,000 rows are added, and when the order is turned around.

**One element per row** does that in jods. Changing one row takes 2.0 ms instead of 2.6 ms. Drawing 1,000 rows takes 40 ms instead of 36 ms, adding 1,000 more takes 65 ms instead of 53 ms, and it needs more memory.

## Web Components runtime {#web-components}

The same list in 9 libraries, measured with a Web Components runner that is not yet in the repo. Milliseconds. **Lower is better.**

Measured on 2027-01-01 on `claude/seven` at `e579cf771`, in Chrome 157.0.8103.78 headless, on Linux x64 with 8 vCPU, Node 24.24.0. 11 interleaved rounds, 3 warmups, median. The values are from the quieter of 2 runs. Lit `3.3.3`, FAST `3.1.4`, Stencil `4.45.8`, Lume Element `0.17.1`, Hybrids `9.2.3`, Atomico `2.2.0`, Web Component Base `6.2.1`.

Layout puts a floor of about 8.8 ms under every library when 1,000 rows are updated.

| Library | Create 1,000 | Update 1,000 | Swap | Clear | Update one row | Remove one row |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| jods (`jods/html`) | 16.7 | 9.9 | 2.5 | 1.6 | 2.1 | 2.1 |
| jods (`jods/h`) | 17.6 | 11.4 | 2.5 | 1.5 | 2.3 | 2.8 |
| Lit 3.3.3 | 17.3 | 9.4 | 2.1 | 2.5 | 1.6 | 1.9 |
| FAST 3.1.4 | 18.7 | 8.9 | 1.8 | 2.9 | 1.9 | 5.7 |
| Stencil 4.45.8 | 17.0 | 9.1 | 2.2 | 1.9 | 2.2 | 2.9 |
| Lume Element 0.17.1 | 18.9 | 9.5 | 1.5 | 1.7 | 1.4 | 5.9 |
| Hybrids 9.2.3 | 19.7 | 8.9 | 18.4 | 2.0 | 2.4 | 2.9 |
| Atomico 2.2.0 | 19.8 | 13.5 | 3.6 | 1.9 | 2.9 | 3.4 |
| Web Component Base 6.2.1 | 22.4 | 14.0 | 6.5 | 2.3 | 6.4 | 13.5 |

jods/html is fastest at creating rows, and jods is fastest at clearing (jods/h 1.5 ms, jods/html 1.6 ms), close behind the leaders on removing one row, and about 0.5 to 1 ms slower on full updates and swaps. Create: jods/html is fastest at 16.7 ms, ahead of Stencil (17.0) and Lit (17.3). Clear: jods wins. jods/h takes 1.5 ms and jods/html 1.6 ms, the fastest of all 9. Lume is next at 1.7, then Stencil 1.9 and Lit 2.5.

Remove one row: jods/html takes 2.1 ms, second only to Lit (1.9). It's ahead of Stencil and Hybrids (2.9), FAST (5.7) and Lume (5.9). Update one row: jods takes 2.1 ms. That's slower than Lume (1.4), Lit (1.6) and FAST (1.9), but faster than Stencil (2.2) and Hybrids (2.4). Update 1,000: jods takes 9.9 ms, against FAST and Hybrids 8.9, Stencil 9.1, Lit 9.4 and Lume 9.5. The gaps are within about 1 ms, on top of the 8.8 ms layout floor. Swap: jods takes 2.5 ms, behind Lume (1.5), FAST (1.8), Lit (2.1) and Stencil (2.2). Hybrids takes 18.4 ms. `jods/h` is slower than `jods/html` on create, on updating 1,000 rows, on updating one row, and on removing one row.

This run did not measure Firefox, WebKit, store speed, or the size of these bundles. The page table above is a different test.

## In the store {#store}

Only the state, without a page, in Node. Times per second. **Higher is better.**

Measured on 2027-01-01 with `bench/store.mjs` adapted for 7.0, on `claude/seven` at `ac1f113da` plus `2a8b56923`, `27d2e7e01` and `e8d079af3`, against jods 6.2.6. Node 24.24.0, Linux x64. The numbers are the median operations per second over 7 interleaved rounds.

|  | 6.2.6 | 7.0 |
| --- | ---: | ---: |
| Create a store | 146,000 | 152,000 |
| Create a store and read everything in it | 5,468 | 5,636 |
| Change a value | 3.06 million | 2.49 million |
| Change a value four levels deep | 1.38 million | 1.23 million |
| Change a value 1,000 times in a batch | 5,600 | 7,400 |
| Change a value and copy the store | 407,000 | 586,000 |
| Change a value and read a computed one | 1.45 million | 2.23 million |
| Change a value with 100 subscribers | 81,000 | 237,000 |

7.0 is faster at creating a store, at a batch, at copying, at computed values, and with 100 subscribers. Creating a store and reading everything in it is about the same in the two versions, within the noise from one run to the next. It is slower at a plain write and at a deep write in this micro bench. A separate `pnpm bench:runtime` run: a shallow write went from 1.31 million to 1.44 million, a deep write from 727,000 to 770,000, fan-out from 66,000 to 213,000, and `store()` from 150,000 to 148,000. So the runtime writes are on par or faster, and `store()` is a little slower.

The table below keeps the earlier comparison with other libraries. Only the jods column is updated, and only where this run has a 7.0 number. The Valtio, Zustand and Preact signals numbers are still the earlier measurement, so do not read a winner from a row that mixes the two.

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Create a store | 152,000 | 2,700 | 340,000 | 370,000 |
| Create a store and read everything in it | 5,636 | 2,300 | 110,000 | 160,000 |
| Change a value | 2.49 million | 2.7 million | 5.9 million | 11 million |
| Change a value four levels deep | 1.23 million | 1.6 million | 4.6 million | 4.7 million |
| Change a value 1,000 times in a batch | 7,400 | 2,900 | 6,200 | 31,000 |
| Change a value and copy the store | 586,000 | 200,000 | - | - |
| Change a value and read a computed one | 2.23 million | 520,000 | - | 26 million |
| Change a value with 100 subscribers | 237,000 | 300,000 | 950,000 | 260,000 |

- **Valtio** is the closest relative: you change values directly in both, also deep inside.
- **Zustand and Preact signals** keep plain objects here. You replace what changed, copying each level on the way. Preact signals can also hold one signal per value, which would be faster still.
- **Creating:** jods prepares the values inside when you first use the store, and Valtio prepares all of them at once. Creating a store and reading everything in it is about the same in 6.2.6 and 7.0, within the noise from one run to the next. The Valtio, Zustand and Preact signals numbers on that line are still the earlier measurement.
- **Copying** is `json()` in jods and `snapshot()` in Valtio. The other two do not need it: their state is replaced, never changed, so it already is a copy.
- **Computed values** in Valtio come from its extra package `valtio-reactive`. Zustand has none.
- **Subscribers** are told at once in every library. For Valtio we had to ask for that: normally it tells them a moment later, once for all changes. The batch test uses that normal way. Zustand has no batch and tells them 1,000 times.
- **With 100 subscribers,** the 7.0 run is 237,000, against 81,000 for 6.2.6 in the same run. The other library numbers on that line are the earlier measurement. jods does more for each call: it notes again what each subscriber reads, so that later it calls only those a change is for. Valtio and Zustand only call each function, and Preact signals only notes that the signal was read.

## jods over time {#versions}

The page rows below are still the earlier measurement, not the 7.0 page table above. The store rows add 6.2.6 and 7.0 from the store run on 2027-01-01. A row with no number from that run says so.

| | 3.4 | 4.0 | 4.10 | 5.0 | 6.2.6 | 7.0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows (ms) | 57 | 41 | 43 | 33 | no data from this run | no data from this run |
| Add 1,000 more (ms) | 72 | 60 | 58 | 59 | no data from this run | no data from this run |
| Change the text in one row (ms) | 7.3 | 5.7 | 5.3 | 3.9 | no data from this run | no data from this run |
| Select a row (ms) | 3.6 | 2.8 | 3.2 | 1.3 | no data from this run | no data from this run |
| Swap rows 2 and 999 (ms) | 6.6 | 41 | 6.2 | 5.2 | no data from this run | no data from this run |
| Turn the order around (ms) | 31 | 36 | 38 | 34 | no data from this run | no data from this run |
| Remove a row (ms) | 23 | 6.1 | 6.8 | 4.9 | no data from this run | no data from this run |
| JavaScript memory with 1,000 rows | 2.2 MB | 2.3 MB | 2.3 MB | 0.8 MB | no data from this run | no data from this run |
| Create a store (per second) | 220,000 | 170,000 | 270,000 | 230,000 | 146,000 | 152,000 |
| Create a store and read everything in it (per second) | 10,000 | 5,900 | 7,800 | 8,700 | 5,468 | 5,636 |
| Change a value (per second) | 1.2 million | 1.9 million | 2.0 million | 2.7 million | 3.06 million | 2.49 million |
| Change a value four levels deep (per second) | 530,000 | 1.1 million | 1.1 million | 1.1 million | 1.38 million | 1.23 million |
| Change a value 1,000 times in a batch (per second) | 4,300 | 6,200 | 6,800 | 5,200 | 5,600 | 7,400 |
| Change a value and copy the store (per second) | 1.2 million | 860,000 | 930,000 | 740,000 | 407,000 | 586,000 |
| Change a value and read a computed one (per second) | 2.1 million | 1.4 million | 1.8 million | 1.9 million | 1.45 million | 2.23 million |
| Change a value with 100 subscribers (per second) | 22,000 | 21,000 | 27,000 | 50,000 | 81,000 | 237,000 |

The 6.2.6 and 7.0 store numbers come from one run on 2027-01-01. They are not the same measurement as the 3.4 to 5.0 columns.

**Version 5 has a new core.** Next to 4.10, it selects a row in less than half of the time, needs about a third of the JavaScript memory, and is almost twice as fast with 100 subscribers. Drawing 1,000 rows, changing one and removing one took about a quarter less time, and plain changes are 1.4 times as fast.

**Slower than in 4.10:** changing a value and copying the store, by 21%, and 1,000 changes in a batch, by 24%. Measured alone, each in its own process, it was more: copying was about half as fast, and the batch about a third slower. Creating a store took 13% longer, which can be chance. Copying was fastest in 3.4.

Take these differences as a direction, the better and the worse ones. The rounds of one version differ so much that some of its rounds are like some of the other version. Only when selecting a row was each round of version 5 faster than each one of 4.10.

Swapping was slow in 4.0, and 4.3.1 fixed that.

In 3.4, swapping rows and turning the order around only changed the text inside the rows. Since 4.0, the rows themselves move. So these two lines do not compare the same work.

## Size {#size}

What you import to make a store the usual way (2027-01-02), minified and gzipped with [size-limit](https://github.com/ai/size-limit). For Redux Toolkit that is `configureStore` with `createSlice`. `node scripts/sizes/write.mjs` measures again and updates this table.

| Library | Version | Import | Gzipped |
| --- | --- | --- | ---: |
| jods | 6.3.0 | `{ store }` | 2.53 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1.60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8.98 kB |

**Takeaway:** jods is bigger than Zustand, Valtio and Preact Signals, and smaller than Redux Toolkit as it is usually used. `configureStore` alone is 2.44 kB, which is smaller than jods. Most of `store` is the code that follows nested objects and arrays, and tells only the readers of what changed. Valtio follows nested objects too, in much less code.

[Bundle Size](./bundle-size) shows what each jods feature adds.

## How we measured {#method}

| | |
| --- | --- |
| Date | 2027-01-01 for the 7.0 page speeds and the 7.0 store speeds. 2027-01-02 for the 7.0 code sizes. 2026-12-25 for the earlier store speeds |
| Versions | jods `e579cf771` for the 7.0 page speeds. jods 6.2.6, and `claude/seven` at `ac1f113da` plus `2a8b56923`, `27d2e7e01` and `e8d079af3`, for the 7.0 store speeds. jods `5.0.1`, `4.10.0`, `4.0.1` and `3.4.0` for the earlier store speeds. The 7.0 build on this branch for the code sizes. Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.1`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Machine | The 7.0 page run: Linux x64 with 8 vCPU. The 7.0 store run: Linux x64. The earlier store run: a cloud server with 4 cores at 2.3 GHz |
| Software | The 7.0 page run: Node 24.24.0, Chrome 157.0.8103.78. The 7.0 store run: Node 24.24.0. The earlier store run: Node 22.24.0, Chrome 159 |

- The 7.0 page numbers are the middle one of 2 times 7 rounds, not 15. The 7.0 store numbers are the median of 7 interleaved rounds, from `bench/store.mjs` adapted for 7.0. The earlier store numbers are still the middle one of 15 rounds, each in a new order. After each change on the page, a check makes sure the result is right.
- Everything comes from npm, in the version that people install. Only Valtio is held at 2.x: npm already gives an alpha of version 3, and `valtio-reactive` does not run with it.
- The numbers move from round to round: the highest value is often almost twice the lowest. Take differences of less than a third as equal. The machine is not always equally quiet, so do not compare these numbers with an older version of this page. The lowest and highest values are in [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- Memory is what JavaScript holds after a cleanup, without the elements of the page. Those take about 8 MB with every library.
- The row with 100 subscribers was wrong until December 25, 2026. Our test added the same function 100 times, and jods 4 and Zustand keep a function only once, so they had much less to do. Now each library gets 100 different functions.
- We wrote these tests ourselves. If one is unfair to a library, [tell us](https://github.com/clamstew/jods/issues).

Run them yourself, in about 20 minutes. You need Google Chrome, or set `CHROME` to the path of a Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 15
```

For what each library is good at, see the [Comparison](./comparison).
