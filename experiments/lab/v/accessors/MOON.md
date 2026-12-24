# 4. Accessors

One getter and setter per key, objects are sealed. Arrays are all holes with index accessors on a shared prototype, so `list[0] = x` and `list[list.length] = x` work.

Result: 1,945 B gzip for the table app, correct on 250 random programs. Loud: new key, delete, Object.assign with a new key. Works: index writes, swap, all mutating methods. Silent: `list.length = 0`, `delete list[0]`, a write past the end + 1. Also wrong without a sound: Object.keys(list) is empty and structuredClone gives nulls. An empty list has nothing to read, so reading the list itself must subscribe (the random check found this). See breaks.mjs.

Time in ms on a very busy machine, 3 rounds, noisy (edit, draw, select): 2.23, 21.98, 0.87. jods in the same run: 12.32, 84.23, 12.50.

Missing: Its board.js differs: all keys declared first, and a test-only Proxy rewrites `delete` as `= undefined`. 51 B smaller than the Proxy store with the same precision (signals), which also has computed(). Missing in every store of this batch: Date, Map and other built-ins, onUpdate, sync flush, undo, sync, a stop on render loops, one view's error stops the others, no unmount but a check for a disconnected root. The html is parts/mini.js (1,150 B alone; its own list of gaps is at the top of that file).
