# 1b. No tracking, no get trap

The tree is wrapped when it is stored, so there is only a set and a delete trap.

Result: 1,612 B gzip for the table app, correct on 250 random programs. Reading 2,000 values takes 0.10 ms in place of 0.41 ms (parts/reads.mjs, Node). The input object is changed: it holds proxies afterwards.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 1.61, 14.28, 0.69. jods in the same run: 12.32, 84.23, 12.50.

Missing: Cost of wrapping moves to the write. Frozen input throws. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
