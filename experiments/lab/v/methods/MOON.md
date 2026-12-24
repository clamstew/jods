# 7. A class for state

`store(new Todos())`: methods write, any other write throws. One redraw after the outer method.

Result: 1,770 B gzip for the table app, correct on 250 random programs. Loud and simple, no tracking. `op(this)` inside a method still lets anything write while it runs.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 3.18, 22.62, 0.60. jods in the same run: 12.32, 84.23, 12.50.

Missing: After an `await` in an async method writes throw. A method that reads a private #field throws, since `this` is a Proxy. Subclass writes in the constructor are fine. Own table.js and board.js. Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
