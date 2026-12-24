# 2. Plain reads in the view

The view gets the raw objects, only the outside store is a Proxy.

Result: 1,678 B gzip for the table app, correct on 250 random programs. Reads of 2,000 values: 1.4 us in place of 414 us. A handler that writes to a plain row is silent (the check fails on the first click), so html redraws after every handler. `store(row)` maps a row back.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 2.92, 26.02, 0.63. jods in the same run: 12.32, 84.23, 12.50.

Missing: Writes to a plain row outside a handler (a timer, a callback, between two awaits) are silent until something else redraws. Throwing would need frozen data, and the Proxy could then not write to its own target. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
