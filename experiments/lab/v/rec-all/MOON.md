# Batch C, idea 8: one log for undo, saving, sync and replay

`node v/rec-all/test.mjs`. No `lib.js`.

Idea: `log(s).save("todos").sync(new BroadcastChannel("todos"))`, then `.undo()`, `.redo()`, `.replay(n)`. After each change the store's snapshot is diffed once; the records go to the undo list, the saved log, the other tabs and the list for replay.
Result: 2,615 B on top of jods, against 8,996 B for history (2,834), persist (2,915) and sync (3,970) together.
Test: 300 programs alone (6,000 undos and redos, reload, replay) and 300 on two pages with 1,101 undos in between: pages, disks and replays end equal. Undo takes back only my change, also when others wrote after me, where `jods/history` undid the other change (see `rec-undo`).
Learned: the parts fit together without rules for pairs. Undo is a normal change with another name, so it is saved and synced like any other.
Missing, and this is most of the 8,996 B: computed values, throttling and merging of typing into one step, limits (the lists grow forever), `canUndo` for a page, allowed and blocked keys, message checks, size limits, reconnects, versions and migration, other storages, error reports, two tabs saving to one key (each tab needs its own here), Date. Rows need an `id`. A fair guess is 4 to 5 kB with the parts that people need.
