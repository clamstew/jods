# Older tests that still fail on 7.0

38 of 3184. Each line: where the test is, its name, what it said. Issue: https://github.com/clamstew/jods/issues/689

## agents-page.test.ts

- 32: has examples that type-check. `import { computed, store } from "./index";`
- 59: has examples that run. `notes.subscribe is not a function`

## dev-hints.test.ts

- 103: onUpdate() with swapped arguments, a part of a store, or no store. `expected [ …(2) ] to deeply equal [ StringContaining{…}, …(2) ]`
- 554: gives hints with the development condition. `expected [ …(10) ] to deeply equal [ …(12) ]`
- 563: has none without it. `expected [ 'threw', 'threw', …(4) ] to deeply equal [ 'threw', 'threw', …(4) ]`

## frameworks/react/react-sync-integration.test.tsx

- 378: cleans up sync when component unmounts. `expected undefined not to be undefined`

## history/other-tab.test.ts

- 92: a batch() that is open when it arrives stays one step. `expected 3 to be 1 // Object.is equality`

## persist/persist-full-storage.test.ts

- 40 (3 times): tells the console once, and saves again when there is room. `expected "error" to be called 1 times, but got 0 times`

## persist/persist-local-sync-tabs.test.ts

- 300: formal both-2: skipped takes prevent the storage/sync loop. `no 70 ms timer for T2 (have T1:70)`
- 352: non-settling loop case settles on the last write. `expected [ 2, 2, 1 ] to deeply equal [ 2, 2, 2 ]`
- 367: matrix of delay + typing intervals all settle on the last write. `expected { passed: 108, total: 126, …(1) } to deeply equal { passed: 126, total: 126, …(1) }`

## persist/persist-order.test.ts

- 346: ends with the last write whatever order storage works in. `run 36: expected { a: 6, b: -1 } to match object { a: 7 }`

## persist/persist-shared-keys.test.ts

- 336: runs no computed more often, and a reader does not follow what only the hint reads. `expected [] to have a length of 1 but got +0`

## persist/persist-tabs.test.ts

- 611: an event during an open beginBatch() waits for commitBatch(). `expected [ 1, 1 ] to deeply equal [ +0, +0 ]`
- 934 (8 times): the other tab reverses the list: each task keeps its method, getter and computed value. `expected [ [ 1, +0 ], [ 2, +0 ], …(2) ] to deeply equal [ [ 3, +0 ], [ 2, +0 ], …(2) ]`
- 1042: the chosen item gets its real id at both places: it stays one object. `Cannot set properties of null (setting 'id')`

## persist/security.test.ts

- 232: filters once per save, reports a throwing filter, and leaves json() alone. `expected "spy" to be called 1 times, but got 0 times`

## sync/sync-lost-writes.test.ts

- 119: does not hold back an answer after a write that changed nothing. `expected [ { …(2) } ] to deeply equal [ { note: { __old: '', …(1) } } ]`
- 192: applies all of a remote change when a subscriber throws. `expected "spy" to be called with arguments: [ Error: subscriber ]`
- 554: items that are stores stay stores. `expected undefined to be type of 'function'`

## sync/sync-safe-fixes.test.ts

- 179 (2 times): a relay whose second filter throws still tells the third. `expected [] to deeply equal [ Array(1) ]`
- 249: closes every gap in a list. `expected [Function] to throw an error`
- 256: sets and removes every key next to a computed one. `expected [Function] to throw an error`
- 263: a subscriber can patch too, and keeps its own errors. `expected [ [], { x: 1, y: 1 } ] to deeply equal [ [ 'inner' ], { x: 1, y: 1 } ]`
- 321: sends the change with the next write. `expected [Function] to throw an error`
- 327: sends it again after the reconnect delay when the socket is closed. `expected [Function] to throw an error`
- 353: goes back to zero after a send. `expected "spy" to be called 1 times, but got 0 times`

## sync/sync.test.ts

- 276: should send changes from local store to socket. `Cannot convert undefined or null to object`
