# How to repeat the numbers

For the small core, [`claude/moon-five`](https://github.com/clamstew/jods/tree/claude/moon-five). `jods` is this branch, `jods45` is jods 4.5.0.

```bash
git switch claude/moon-five
cd experiments/lab
bash setup.sh                    # once per clone: gets jods 4.5.0 from its tag
```

It needs esbuild, preact, @preact/signals, lit and playwright-core in `/tmp/jods-bench` (made by `node bench/run.mjs`) or in `$LAB_MODULES`, and Chrome at `/opt/pw-browsers/chromium` or in `$CHROME`.

## Size, gzip

| Command | What it counts | 4.5 | Small core |
| --- | --- | ---: | ---: |
| `node lab.mjs size jods45,jods,preact,preact-memo,preact-signals` | A page with a table, with the library in it. Preact 5,844, with `memo` rows 7,259, with signals 8,562 | 10,110 | 6,671 |
| `node addon.mjs v/jods45/src,../../src` | Store, element and html | 9,779 | 6,350 |
| | + `computed` | 376 | 202 |
| | + `batch` | 820 | 57 |
| | + `json()`, which reuses parts that did not change | 824 | 199 |
| | + undo of `src/record`. Fewer options than `jods/history` | 2,851 | 557 |
| | + sync of `src/record`. Fewer options than `jods/sync`: no filters for keys, nothing sent for a new connection | 4,824 | 730 |
| `python3 cuts.py` | What the table page saves without one feature. Written for the version of 18:15 UTC | | |

Not mangled, no types, development messages removed as in a production build.

## Tests

| Command | Result |
| --- | --- |
| `bash tests.sh` | The tests of jods. html 172 of 173, element 233 of 245, core 805 of 876, list 16 of 16, stream 31 of 31, batch 36 of 53 |
| `node lab.mjs check jods` | 250 random programs on a page in Chrome: right |
| `node store-fuzz.mjs ../../src 5000` | Random store programs: right |
| `node record-fuzz.mjs ../../src 2000` | Undo, redo and two synced stores: right. One side writes at a time |
| `cd check && node build.mjs && node fuzz.mjs five 3000` | An independent agent's random programs, compared with plain objects: right |
| `cd check && node probe.mjs` | The same agent's small cases, next to 4.5 |
| `cd check && lib=five node --expose-gc perf.mjs` | Its long lists with computed values. `lib=v45` for 4.5 |

The repository's own fuzzer, on this core:

```bash
git -C ../.. archive origin/main scripts/fuzz | tar -x -C /tmp
node fuzz-build.mjs "$PWD/../../src" /tmp/scripts/fuzz/new
cd /tmp/scripts/fuzz && node fuzz.mjs new 50 31 --oracle --kind . --jobs 2
```

It finds two kinds of cases. A subscriber that changes what it reads without end stops after 100 times, so its last run is behind. A computed value that reads itself through `json(store)` can be old, as in 4.5.

## Speed

Milliseconds are CPU time of the script on the page. Compare only numbers from the same run. `time` waits for a lock file; set `LAB_LOCK` to any path if the default folder does not exist.

`ROUNDS=2 node lab.mjs time jods45,jods,preact,preact-memo,preact-signals`, 1,000 rows, load 8.5:

| ms | Draw | Add | Edit | Every 10th | Select | Swap | Remove | Reverse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4.5 | 8.01 | 10.06 | 1.14 | 1.40 | 1.09 | 1.21 | 1.33 | 3.16 |
| Small core | **4.47** | **5.47** | 0.61 | 0.68 | 0.62 | 0.85 | 0.66 | **2.03** |
| Preact | 6.26 | 6.61 | 1.02 | 1.00 | 1.00 | 1.03 | 0.99 | 3.25 |
| Preact, `memo` rows | 9.42 | 7.21 | 0.35 | 0.83 | 0.34 | **0.33** | **0.30** | 3.74 |
| Preact with signals | 13.39 | 9.65 | **0.01** | **0.07** | **0.17** | 0.42 | 0.44 | 4.11 |

`node scale.mjs jods45,jods`, ms per write:

| | 4.5 | Small core |
| --- | ---: | ---: |
| 5,000 elements, one row each: change one row | 0.04 | 0.06 |
| 10,000 elements that read one store: write a key that nobody reads | 0 | 0.06 |
| The same: write the key that all read | 24.6 | 20.2 |
| One element with 10,000 rows: change one row | 26.9 | 9.4 |

`perf.mjs`, sorted and summed computed values over 10,000 rows, ms:

| | 4.5 | Before the fix | Now |
| --- | ---: | ---: | ---: |
| A write elsewhere | 0.01 | 12.8 | 0.08 |
| Change one row | 54 | 47.5 | 27 |
| `json()` after one change | 2.7 | 39.9 | 5 to 7 |

## Memory

`node shared/mem.mjs jods45,jods,preact,preact-signals /tmp`, bytes per row of the table:

| | JavaScript | Browser's own objects | Together |
| --- | ---: | ---: | ---: |
| 4.5 | 2,137 | 8,277 | 10,414 |
| Small core | 602 | 7,973 | 8,575 |
| Preact | 1,164 | 7,901 | 9,065 |
| Preact with signals | 3,944 | 7,901 | 11,845 |

`node leak.mjs jods45,jods`: what stays after 1,000 elements, subscribers and computed values are gone. 4.5 keeps 8.4 MB of 8 MB for computed values that were read once, the small core 0.01.

## What was wrong here before

- Memory counted only JavaScript, so the difference to Preact looked larger than it is
- Preact with signals was missing. It is several times faster when one row changes, and the slowest at drawing
- Rows that draw alone (`claude/moon-five-rows`) show old values when `.map()` changes a variable outside: group headers, numbers, totals after the list

## Items instead of places (`claude/moon-items`)

What it does, what it cannot, and what never to claim: `MOON.md`. gzip bytes on top of store, element and html: `history` 3,558, `sync` 3,338, both 3,708, both with `persist` 3,946.
