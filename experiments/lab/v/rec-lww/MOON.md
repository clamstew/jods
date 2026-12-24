# Batch C, idea 4: two-tab sync without a server

`node v/rec-lww/test.mjs`. No `lib.js`.

Idea: a tree of values, each with [clock, client]; the newest wins per field. Rows by `id`, order by a text key between the neighbours. Every message says what its sender had seen; a peer that misses something drops the message and asks, and gets everything newer than it has.
Result: 1,759 B, 1,955 B with the part that writes into the store. 1,000 runs with 3 tabs, one late, any order, 1 in 5 deliveries lost (10,362): all end equal, also the app's own copy. 300 of 300 runs with edits to different fields while rows move: nothing lost.
Learned: the end being equal is not enough. The first version merged whatever arrived and ended equal, but in between it showed half rows: a move that arrives before its insert makes a row without fields. The random test only found it because the app then crashed. Waiting for the cause of a message fixed it.
Price: the whole state as a message is 246 kB against 65 kB of JSON (path and clock per field). One edit in 1,000 rows took 25 ms, because the tree's plain view does not share objects with the app's state.
What people will see: one deletes a row, the other edits it: the row is gone with what was typed. Two people edit one text: one of the texts is gone.
Missing: removed rows are kept forever, no merging inside a text, no limits on what a peer may send, moves of an object between two lists are remove plus insert.
