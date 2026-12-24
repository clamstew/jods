# 10. Computed values as getters

`{ items: [], get total() {...} }`, also on a class. The signal of a key is a cached computed when the key is a getter.

Result: 2,129 B gzip for the table app, correct on 250 random programs. 133 B more than signals (whose size leaves out its own unused computed()). One run for three reads, a view of `big` stays still when only `total` changes, setters work (try.mjs).

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 7.36, 21.93, 1.35. jods in the same run: 12.32, 84.23, 12.50.

Missing: Not cached when only read outside views. JSON.stringify holds the values, a spread copy freezes them to plain values. Assigning to one throws an unclear TypeError. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
