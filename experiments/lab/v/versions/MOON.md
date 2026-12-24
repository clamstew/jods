# 3. A version per object

A view keeps a map of object to version. A flush compares them. No subscriber sets, so nothing to clean up.

Result: 1,787 B gzip for the table app, correct on 250 random programs. Same redraws as per-object, and no smaller (1,787 against 1,765 B). The flush visits every view: 1,000 row views and one write is 66 us against 25 us.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 1.56, 18.80, 0.66. jods in the same run: 12.32, 84.23, 12.50.

Missing: A dead view stays in the set until removed by hand. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
