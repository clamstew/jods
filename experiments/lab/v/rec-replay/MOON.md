# Batch C, idea 7: a bug report that runs

`node v/rec-replay/test.mjs` (jsdom from the main checkout, or `$JSDOM`). No `lib.js`.

Idea: `record` keeps the first state, the events (a selector and a value) and only those changes that the user did not make, such as a timer or a server. `shrink` removes steps and rows while the error stays the same. `toTest` writes a `node:test` file.
Result: recording is 1,109 B with diff, all of it 2,009 B. 40 random sessions on a small jods app, 32 ended in an error, all 32 fail the same way again. 26 steps become 3.8 on average, about 22 plays each. The written file fails on the app, and passes after the fix.
Learned: the changes that events make are not needed in the report, only the ones from outside. That keeps the report small and makes it a test of the code, not of the data.
A selector by place breaks on a page with generated names: the first version failed 32 of 32, because the element had a new tag name each time.
Missing: `Date.now`, `Math.random` and fetch (the answer shows as a change from outside, the code that asked runs again in a replay), keys, focus, drag, scroll, shadow roots, several stores, errors that are not thrown ("it looks wrong"), private data in the report. A change that comes later from an own event (a timer in a handler) is taken as from outside and then happens twice.
