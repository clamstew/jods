# next: everything that held, together

The small core (`claude/moon-five`), rows by a row function (`claude/moon-rowfn`), the edit form with `value=` and `key` (`claude/moon-edit-core`), and `onrender()` of 4.6. Undo, sync and saving are not in it: `claude/moon-items`.

**Run:** as in `experiments/lab/RESULTS.md`. The page with a table has 7,652 B, with 4.5 it has 10,110.

**Not in it:** the hints for developers of 4.6, options of `jods/history` and `jods/sync` that are not in `src/record`, types (`@ts-nocheck`).

**Many writes at once** (`experiments/lab/check`: `node build.mjs && node burst.mjs`). An element that delays its own `update()` to the next frame was slow in the first version: each write asked the computed values and compared a long list of reads. Three changes in `src/core/store/engine.ts`: during `batch()` the readers hear once, at the end; an element that heard through a computed value does not compare after each write; `raw()` looks at objects only.

| One step: 1,200 writes, two computed sums, two elements | jods 4.5 | small core before | small core now |
|---|---:|---:|---:|
| with `batch()` | 1.33 ms | 0.91 ms | 0.72 ms |
| without | 1.13 ms | 0.90 ms | 0.86 ms |

This small page does not show how slow the first version was in a larger page: there it used about twice the script time of 4.6 without `batch()`.

**Slower than 4.5:** many elements that each read one key of a store. A write that nobody reads costs 0.08 ms with 10,000 elements, in 4.5 nothing.

**Tests:** batch 17 of 17, core 805 of 876, element 247 of 259, html 176 of 178, list 16 of 16, stream 31 of 31, onrender 14 of 14; 3,000 random programs right. The list of failing tests was not sorted again for this branch.
