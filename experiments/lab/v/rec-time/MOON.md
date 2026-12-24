# Batch C, idea 9: time travel by keeping every state

`node v/rec-time/test.mjs`. No `lib.js`.

Idea: a change makes a new state that shares all parts it did not touch. Undo is a step in a list of states. `produce(state, fn)` takes normal writes on a draft.
Result: 505 B with the draft. 1,500 random programs right, with all old states frozen.

10,000 rows, 1,000 steps that change one field: memory on top of the first state, and time per step (busy machine):

| | MB | ms |
|---|---|---|
| share, copy the list of rows | 80 | 1.5 |
| share, list in blocks of 32 | 1.1 | 0.001 |
| one state plus records | under 1 | 38, nearly all of it `diff` over 10,000 rows; `patch` is 0.1 |
| a whole copy each | about 1,440 (144 for 100) | 37 |
| `jods/history` | about 105 (10.5 for 100; keeps 50 by default) | 24 |

Learned: "every state for free" is not true with a plain array: 10,000 places of 8 bytes are 80 kB for each step, whatever changed. `jods/history` already shares and costs about the same. Only a tree list or records are really small.
The small draft copies each row that it hands out: `find()` over 10,000 rows takes 125 ms against 17 ms with a direct index.
Missing: blocks only have get and set. Insert and remove in the middle, and handing them out as an array, is the hard part and most of the code. Two copies of one object in a state, Map and Set. Shared with other people, a pointer undoes their changes too (see `rec-undo`).
