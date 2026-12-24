# 1. No tracking

A deep Proxy whose get trap only wraps. Any write redraws every view once in a microtask.

Result: 1,618 B gzip for the table app, correct on 250 random programs. The size floor for unchanged app code. An unread key also redraws everything; with one view the page's own comparison makes that cheap.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 0.66, 14.08, 0.72. jods in the same run: 12.32, 84.23, 12.50.

Missing: Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
