# 5. Dirty checking

A structural copy is compared and updated after every handler and after any read of the store root from outside. `await` cannot be hooked, so timers and promises are not patched.

Result: 1,804 B gzip for the table app, correct on 250 random programs. One comparison with nothing changed (rows of 5 keys and a tag, Node, busy machine): 0.3 ms at 1,000 rows, 14 ms at 10,000, 156 ms at 100,000.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 0.94, 23.29, 0.60. jods in the same run: 12.32, 84.23, 12.50.

Missing: A kept row written later (`const row = s.rows[0]; await x; row.n = 1`) is silent. Cycles never end. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
