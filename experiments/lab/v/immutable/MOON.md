# 6. Immutable tree with drafts

`change(s, (d) => ...)`. A draft is a shallow copy behind a Proxy with only a get trap. Results are frozen. `keep(row, deps, fn)` gives back the same template, and html skips it.

Result: 1,879 B gzip for the table app, correct on 250 random programs. Drafts with sharing are about 25 lines. Skipping needs hand-written deps: a row that reads its neighbour or its index is stale without them.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 3.96, 37.71, 0.46. jods in the same run: 12.32, 84.23, 12.50.

Missing: Own table.js and board.js. Trees only: no cycles. The input is frozen. `keep` has one slot per item, so two lists of the same rows undo each other's cache. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
