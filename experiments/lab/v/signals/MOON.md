# 8. A signal per property

Own push-pull core with Sets: clean, maybe, stale. Has computed(), not counted in the size because the table does not use it.

Result: 1,996 B gzip for the table app, correct on 250 random programs. 0 needless redraws for unread keys, title and rows. 231 B more than per-object. The first read of 2,000 values in a view is the slowest of all but getters: 21 ms against 0.4 to 1.5 ms without tracking.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 6.76, 36.21, 2.63. jods in the same run: 12.32, 84.23, 12.50.

Missing: No linked lists as in alien-signals, no cycle error, a computed nobody reads any more stays subscribed. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
