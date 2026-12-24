# 5b. Dirty checking without the copy

As `dirty`, but it just redraws: the templates already compare. Only the root is a Proxy.

Result: 1,621 B gzip for the table app, correct on 250 random programs. Correct, 183 B smaller than `dirty`. Data under the root is plain, so reads cost nothing and structuredClone, class instances and Map work as plain data.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 0.62, 27.43, 0.46. jods in the same run: 12.32, 84.23, 12.50.

Missing: Even a read from outside redraws. A kept row written later is silent, as in `dirty`. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
