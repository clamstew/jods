# How to repeat the numbers

For the small core: [`claude/moon-five`](https://github.com/clamstew/jods/tree/claude/moon-five), and `claude/moon-five-rows`, where the rows of a plain `.map()` draw alone. On both, `jods` is the branch itself and `jods45` is jods 4.5.0.

```bash
git switch claude/moon-five      # or claude/moon-five-rows
cd experiments/lab
bash setup.sh                    # once per clone: gets jods 4.5.0 from its tag
```

It needs esbuild, preact, lit and playwright-core in `/tmp/jods-bench` (made by `node bench/run.mjs`) or in `$LAB_MODULES`, and Chrome at `/opt/pw-browsers/chromium` or in `$CHROME`.

## Size, gzip

| Command | What it counts | 4.5 | five | five-rows |
| --- | --- | ---: | ---: | ---: |
| `node lab.mjs size jods45,jods,preact,preact-memo` | A page with a table, with the library in it. Preact: 5,844, with `memo` rows 7,259 | 10,110 | 6,383 | 6,921 |
| `node entries.mjs ../../src` | Store alone | 5,093 | 1,665 | 1,697 |
| | `jods/element` alone | 2,073 | 1,885 | 2,300 |
| | `jods/html` alone | 3,156 | 3,183 | 3,290 |
| `node addon.mjs v/jods45/src,../../src` | What each optional part adds to store, element and html | | | |
| `python3 cuts.py` | What the table page saves without one feature | | | |

Not mangled, no types, development messages removed as in a production build.

## Tests

| Command | five and five-rows |
| --- | --- |
| `bash tests.sh` | The tests of jods, unchanged. html 172 of 173, element 233 of 245, core 790 of 870, list 16 of 16, stream 31 of 31, batch 36 of 53 |
| `node lab.mjs check jods` | 250 random programs on a page in Chrome: right |
| `node store-fuzz.mjs ../../src 5000` | 5,000 random store programs: right |
| `node record-fuzz.mjs ../../src 2000` | Undo, redo and two synced stores: right. One side writes at a time |
| `node lab.mjs rows jods` (`PROGRAMS=300`) | Only five-rows: 29 of 30 ways to write a list are right. `untold` changes a variable outside the store, without `update()` |

The repository's own fuzzer, on this core:

```bash
git -C ../.. archive origin/main scripts/fuzz | tar -x -C /tmp
node fuzz-build.mjs "$PWD/../../src" /tmp/scripts/fuzz/new
cd /tmp/scripts/fuzz && node fuzz.mjs new 50 23 --oracle --kind . --jobs 2
```

0 findings in 4,248 programs. The number of programs depends on the machine.

## Speed and memory

Milliseconds are CPU time of the script on the page, not the time on the clock. Compare only numbers from the same run. `time` waits for a lock file; set `LAB_LOCK` to any path if the default folder does not exist.

| Command | What it measures |
| --- | --- |
| `ROUNDS=3 node lab.mjs time jods45,jods,preact,preact-memo` | 1,000 rows: draw, add, edit, select, swap, remove, reverse |
| `node scale.mjs jods45,jods` | 1,000 to 10,000 elements on one store |
| `node shared/mem.mjs jods45,jods,preact /tmp` | Heap per row |
| `node leak.mjs jods45,jods` | What stays in memory after 1,000 elements, subscribers and computed values are gone |

One run with 2 rounds, load 9:

| ms | Draw | Add | Edit | Every 10th | Select | Swap | Remove | Reverse | Heap per row |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4.5 | 8.21 | 9.42 | 1.01 | 1.15 | 0.97 | 1.03 | 1.07 | 2.88 | 2,136 B |
| five | 4.50 | 5.43 | 0.85 | 0.85 | 0.81 | 0.98 | 0.82 | 2.18 | 614 B |
| five-rows | 5.10 | 5.80 | 0.06 | 0.31 | 0.86 | 1.09 | 0.89 | 2.35 | 1,028 B |
| Preact | 6.13 | 6.37 | 0.95 | 0.98 | 0.95 | 0.99 | 1.01 | 3.04 | 1,164 B |
| Preact, `memo` rows | 8.14 | 6.97 | 0.28 | 0.73 | 0.32 | 0.30 | 0.25 | 3.38 | |

**Known loss:** a write looks at everyone who read from the same object. With 10,000 elements on one object, a write to a key that none of them reads takes 0.45 ms instead of 0.
