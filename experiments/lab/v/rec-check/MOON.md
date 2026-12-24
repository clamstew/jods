# Batch C, idea 6: `check(adapter)` finds the shortest order of events that breaks a sync

`YJS=<folder with npm i yjs> node v/rec-check/test.mjs`. No `lib.js`.

Idea: give it `do(op)`, `receive(message)`, `state()`. It plays random changes and deliveries, then lets every message arrive. Wrong is: the copies differ, a row is there twice, an added row is gone, it throws, it never stops sending. Then it removes events one by one while it still goes wrong. 1,612 B.

| 1,000 runs, 14 steps, 2 copies | wrong | shortest |
|---|---|---|
| jods/sync, both write everything | 664 | 2 events: both set the title, each ends with the other's |
| jods/sync, one side writes each key (what the docs promise) | 0 | |
| jods/sync, one writer, 3 copies | 0 | |
| by hand: send the whole state | 747 | 2 events, the same swap |
| by hand: send the action | 362 | 2 events, the same swap |
| by hand: per key, `Date.now()`, newest wins | 350 | 2 events: one adds a row, the other edits one, the row is gone |
| the same, equal times decided by name | 361 | 2 events: both add a row, one is gone |
| `rec-lww` | 0 | |
| Yjs, any order | 48 | 2 events: both move one row (remove plus insert), it is there twice |
| Yjs without moves, any order | 0 | |

Learned: every one of them breaks with 2 events, so a page of examples would show more than a proof. `jods/sync` loses for the documented reason; the docs could show this trace.
Harness trap: `line[a + b]` with numbers made one mail box for both directions, and everything was "wrong", Yjs too. A control that must pass is needed.

A real bug, found by `jods-fuzz.mjs` (one writer, more kinds of writes) and cut down in `bug-undefined.mjs`: a new key set to `undefined` arrives as `{}`, so `if (s.error)` is true on the other side. Also `list.push(undefined)`. diff() makes `{ __added: undefined }`, JSON makes `{}` of it, patch() makes an object. `{ __old }` is handled, this is not.
3,000 programs without this and without list/object swaps: `jods/sync` with one writer 0 wrong, `jods/history` back to the start 0 wrong.
Missing: losing messages, reconnects, more than equality (what the person meant), async adapters with timers.
