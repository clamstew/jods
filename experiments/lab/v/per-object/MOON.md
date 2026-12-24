# 9. Subscribers per object

One Set of views per object, not per key.

Result: 1,765 B gzip for the table app, correct on 250 random programs. 231 B smaller than signals. With 205 small views: a title change is 205 redraws (204 needless) against 1; a row label is 3 (2 needless) against 1. State at the root (`title`, `filter`) is the bad case. See parts/redraws.mjs.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 1.96, 21.88, 1.45. jods in the same run: 12.32, 84.23, 12.50.

Missing: Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
