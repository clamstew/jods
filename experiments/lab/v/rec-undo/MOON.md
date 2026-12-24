# Batch C, idea 1: undo from inverse records

`node v/rec-undo/test.mjs`. No `lib.js`.

Idea: you write through a proxy around any object or store. It keeps a shallow copy of each part on the first write of a step and turns it into records that point at the objects themselves, not at indexes. Undo writes the old values back, only where my value is still there.
Result: 895 B, against 2,840 B for `jods/history` on top of jods. Undo and redo right on 10,661 steps with plain objects and 2,138 with a jods store.
With foreign changes in between (rows added, removed, edited on the original): 1,000 of 1,000 programs end with exactly the foreign changes. `jods/history` undoes the other person's last change instead of mine.
Learned: replacing the list is what breaks it. With `rows = rows.filter(...)` allowed it is 621 of 1,000, with `map(q => ({...q}))` too 260: undo then brings back an old list or row object that has no foreign changes. Undo by identity needs `assign` from `rec-diff`.
Also: jods' own `push` ignores `this`, so a proxy around a store misses it. Any "wrap the store" idea has to hand out the plain list methods.
Missing: `canUndo` that a page can follow, a limit on steps, merging typing into one step, computed values, Map and Set, saving the history (records are not JSON).
