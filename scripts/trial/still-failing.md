# Older tests that still fail on 7.0

243 of 3192. Each line: where the test is, its name, what it said. Issue: https://github.com/clamstew/jods/issues/689

## agents-page.test.ts

- 32: has examples that type-check. `import { computed, store } from "./index";`
- 59: has examples that run. `notes.subscribe is not a function`

## batch.test.ts

- 445: does not carry a pending copy into the next unbatched write. `expected [ { n: 2 } ] to be [ { n: 1 } ] // Object.is equality`
- 610: does not let store A's batch suppress store B flushes or nested array writes. `expected [] to deeply equal [ 4 ]`
- 673: keeps an outer batch intact when a nested batch throws and is caught. `expected [ { x: 1, y: 2 } ] to deeply equal [ { x: 1, y: 2 }, { x: 1, y: 3 } ]`
- 704: keeps a sibling store batch intact when another store's batch throws. `expected [ 2 ] to deeply equal [ 2, 3 ]`
- 777: keeps interleaved store batches from flushing each other's writes. `expected [] to deeply equal [ 1 ]`
- 804: keeps a manual sibling batch open after the outer store batch ends. `expected [] to deeply equal [ 1 ]`
- 833: notifies a nested cross-store batch independently of the outer store. `expected [] to deeply equal [ 2 ]`
- 859: ends a cross-store beginBatch() when batch() throws (FV-500-1). `expected true to be false // Object.is equality`

## batch/two-versions.test.ts

- 23 (2 times): batch() of this version says no to a store of 4.5.0, and both go on working. `expected [ [ +0 ], [ +0, 2 ] ] to deeply equal [ [ +0, 2 ], [ +0, 2 ] ]`
- 47: tells subscribers once, also after an earlier batch. `expected [ +0, 2, 4 ] to deeply equal [ +0, 2, 4, 5 ]`
- 72: nests in a batch() of the other version. `expected [ +0, 3, 6 ] to deeply equal [ +0, 3, 6, 7 ]`
- 88: beginBatch() and commitBatch(), also when the other version commits. `expected [ +0, 2, 4 ] to deeply equal [ +0, 2, 4, 5 ]`
- 121: an error in it leaves the store working. `expected [ +0 ] to deeply equal [ +0, 2, 3 ]`

## core/json.test.ts

- 18: should return a copy of the store state. `expected { count: +0, name: 'test' } not to be { count: +0, name: 'test' } // Object.is equality`

## core/life-cycle/on-update-computed.test.ts

- 10: delivers evaluated same-store computed values on snap. `expected 'Burt Macklin' not to be 'Burt Macklin' // Object.is equality`
- 89: does not walk nested computed keys on onUpdate snapshots. `expected 'string' to be 'function' // Object.is equality`
- 188: keeps nested object identity when no nested computed is present. `expected [ 1, 2 ] to be [ 1, 2 ] // Object.is equality`
- 196: keeps nested array identity when a top-level computed is present. `expected [ 1, 2 ] to be [ 1, 2 ] // Object.is equality`

## core/life-cycle/on-update.test.ts

- 64: runs once for something that is not a store, and prints what it throws. `no`

## core/store/assign-batch-back.test.ts

- 22 (2 times): batch: tells each subscriber once, at the end. `s.subscribe is not a function`
- 116: finishes when a subscriber throws, and shows no state in between. `s.subscribe is not a function`

## core/store/computed-perf.test.ts

- 201: throwing subscriber does not break later notifies with computeds. `expected [Function] to throw an error`

## core/store/computed-stale.test.ts

- 239: nested computed assignment updates getState signal-held definition. `expected 'number' to be 'function' // Object.is equality`
- 356: array mutator notifies length observers once. `expected "spy" to be called 1 times, but got 0 times`
- 715: push: throwing subscriber still lets later subscribers run, then rethrows. `expected [Function] to throw an error`
- 738: index assign: throwing subscriber still lets later subscribers run, then rethrows. `expected [Function] to throw an error`
- 761: length assign: throwing subscriber still lets later subscribers run, then rethrows. `expected [Function] to throw an error`
- 1069: computed subscriber is not notified on unrelated writes after a throwing assign. `expected [Function] to throw an error`
- 1778: subscriber throw after a partial read keeps unread deps. `expected [Function] to throw an error`
- 1882: top-level assignment still notifies later path and snapshot subscribers when the first throws. `expected [Function] to throw an error`
- 1909: assign still notifies later path and snapshot subscribers when the first throws. `expected [Function] to throw an error`
- 1938: nested delete still notifies later path, parent, and global subscribers when the first throws. `expected [Function] to throw an error`

## core/store/cross-store-calls.test.ts

- 16: while its own store is being written too. `expected [ +0 ] to deeply equal [ +0, 10, 20 ]`
- 42 (2 times): when another subscriber answers with a write: a computed. `expected [ +0 ] to deeply equal [ +0, 2, 4, 6, 8 ]`
- 94: after it ran a batch on a store with a computed key. `expected [] to deeply equal [ 1, 2, 3, 4 ]`

## core/store/deleted-keys.test.ts

- 300: an element that left reads nothing any more, of a deleted key either. `expected 0 to be greater than 0`

## core/store/follow-all.test.ts

- 73 (5 times): a key, then nothing. `expected 'a b deep' to be 'a' // Object.is equality`
- 82 (2 times): everything and another store, then nothing. `expected 'a b deep x y' to be 'a b deep x' // Object.is equality`
- 86: a computed, then nothing: (state, prev) still gets every change. `expected [] to deeply equal [ 'none', 'state' ]`
- 112: a subscriber added inside another one: each keeps its own. `expected [] to deeply equal [ 'inner', 'outer' ]`
- 136: a subscriber that runs inside another one's run: each keeps its own. `expected [] to deeply equal [ 'mine', 'other' ]`

## core/store/getters.test.ts

- 167: in a getState(), `this` of a getter is that copy. `expected [ 5, 5 ] to deeply equal [ 9, 5 ]`

## core/store/key-tracking.test.ts

- 285: writes after an unclosed beginBatch() arrive at its commit. `expected 1 to be 2 // Object.is equality`

## core/store/many-listeners.test.ts

- 62: new and deleted keys, whole objects, computed values and batches still reach everyone, in the same order. `expected '' to be 'key,spread,computed' // Object.is equality`

## core/store/missed-notify.test.ts

- 70 (55 times): own: set still reaches everyone, then throws. `expected [Function] to throw an error`
- 101: the first of two errors is the one thrown. `expected [Function] to throw an error`
- 110: the example from the issue. `expected [Function] to throw an error`

## core/store/nested-waves.test.ts

- 120 (2 times): a subscriber that reads everything with getState() still does after it threw. `expected [Function] to throw an error`
- 162 (3 times): a write: nobody is given an older state after a newer one. `expected [ +0 ] to deeply equal [ +0, 1, 2 ]`

## core/store/only-what-it-read.test.ts

- 34: read one row: hears of that row only. `expected +0 to be 1 // Object.is equality`
- 45: read the length. `expected +0 to be 1 // Object.is equality`

## core/store/proxy.test.ts

- 17: has getState, subscribe and toJSON, which are not keys. `expected 'undefined' to be 'function' // Object.is equality`
- 86: takes the key away and tells its readers. `expected [ 1, 1 ] to deeply equal [ 2, 1 ]`

## core/store/right-in-4-6.test.ts

- 40: runs once more when it changes what it read, not again and again. `expected 100 to be 102 // Object.is equality`
- 52: two that change what the other one read come to an end. `expected [ 1, 1, 100, 1 ] to deeply equal [ 4, 3, 104, 103 ]`
- 61: reads right after its write what another one made of it. `expected [ +0 ] to deeply equal [ +0, 14 ]`
- 76: does not hold the subscribers of another store. `expected +0 to be 10 // Object.is equality`
- 91: each store waits for its own commit. `expected [ 'a0', 'b0', '-', 'b1', 'a1' ] to deeply equal [ 'a0', 'b0', 'b1', '-', 'a1' ]`

## core/store/shallow-write-regressions.test.ts

- 100: still advances pb and clears the shared snapshot slot. `expected [Function] to throw an error`

## core/store/stack-review-repros-2.test.ts

- 88: computed assigned to plain key is stored and settable. `expected 'number' to be 'function' // Object.is equality`
- 132: after throwing subscriber, later notifies show current state. `expected [Function] to throw an error`

## core/store/store-in-store.test.ts

- 550: subscribers that come and go leave nothing in the inner store, even if it was written meanwhile. `expected [ +0, +0 ] to deeply equal [ 1, 1 ]`

## core/store/subscribe-retrack.test.ts

- 204: restores prior deps when retrack throws before reading anything. `expected [Function] to throw an error`
- 469: restores prior deps when notify throws after a partial read. `expected [Function] to throw an error`
- 514: restores foreign-only deps when notify throws before any own-store read. `expected [Function] to throw an error`
- 540: clears STORE_SNAP when a notify subscriber throws. `expected [Function] to throw an error`
- 624: flushes pending computed on assign even when a subscriber throws. `expected [Function] to throw an error`
- 650: runs later computed subscriber when an earlier assign subscriber throws. `expected [Function] to throw an error`

## core/store/symbol-keys.test.ts

- 187: does not bump the key generation when a Symbol key is added or deleted. `expected { b: 19, [Symbol()]: 19 } to be NaN // Object.is equality`

## dev-hints.test.ts

- 103: onUpdate() with swapped arguments, a part of a store, or no store. `fn is not a function`
- 119: subscribe() with a function that takes the state. `expected [] to deeply equal [ StringContaining{…} ]`
- 563: gives hints with the development condition. `Command failed: /opt/node22/bin/node -C development --input-type=module -e `
- 572: has none without it. `Command failed: /opt/node22/bin/node --input-type=module -e `

## docs/faq.test.ts

- 294: the object that went into the store does not update the page, the one in it does. `expected 1 to be 2 // Object.is equality`

## docs/guides.test.ts

- 8: only readers are told, and batch() makes one call. `expected [ 'Pip Hazel', 'Pip Oak' ] to deeply equal [ 'Pip Hazel', 'Ash Hazel', 'Pip Oak' ]`

## docs/which-tool.test.ts

- 60: onUpdate runs per write, or once with batch(). `expected "spy" to be called 3 times, but got 0 times`

## element/auto-track.test.ts

- 555: explicit store still re-renders when a given render does not read it. `expected 1 to be 2 // Object.is equality`
- 626: mixes explicit custom JodsStoreLike with undeclared jods store reads. `expected 'c0/j1' to be 'c5/j1' // Object.is equality`

## element/element.test.ts

- 1050: first paint that increments its store stops after one write. `expected 3 to be 1 // Object.is equality`
- 1071: connect paint that writes an observed attribute paints once. `expected 3 to be 1 // Object.is equality`
- 1091: connect paint that calls update() paints once. `expected 3 to be 1 // Object.is equality`
- 1109: connect paint that calls update() once still paints once. `expected 2 to be 1 // Object.is equality`
- 1197: connect write resets the spin counter. `expected 2 to be 8 // Object.is equality`
- 1336: spin cap stops update()-scheduled render loops. `expected "warn" to be called at least once`
- 1670: gated first paint with no store reads still repaints when the gate opens. `expected 'loading' to be '42' // Object.is equality`
- 1753: store notifications call an overridden update(), not _paint(). `expected +0 to be 1 // Object.is equality`
- 1781: overridden update() with rAF still re-tracks conditional reads. `expected 1 to be 2 // Object.is equality`
- 1815: documented rAF update recipe paints once on connect. `expected '1' to be '2' // Object.is equality`
- 1911: subscribe() throw does not call ondisconnect and still surfaces the error. `expected [Function] to throw an error`
- 1973: surfaces a later store subscribe() throw and unsubscribes. `expected [] to include 'subscribe boom'`
- 2010: surfaces subscribe() errors when the throwing store is first. `expected [Function] to throw an error`
- 2041: reconnects after a subscribe() throw. `expected undefined to be null`
- 2368: rAF update() can call _paint() after the element is removed. `expected 1 to be 2 // Object.is equality`
- 2420: renders a custom store that calls its listener during subscribe. `expected '1' to be '2' // Object.is equality`
- 2450: reconnects a custom store that calls its listener during subscribe. `expected +0 to be 1 // Object.is equality`
- 2478: drops the listener when subscribe removes the element, then reconnects cleanly. `expected true to be false // Object.is equality`
- 2526: keeps one listener per store after removal during the first store subscribe. `expected +0 to be 1 // Object.is equality`
- 2574: keeps a single listener when subscribe reconnects the element. `expected +0 to be 1 // Object.is equality`
- 2630: custom store write during the first connect paint catches up. `expected '1' to be '2' // Object.is equality`
- 2755: connect bag does not hijack a nested subscribe on another store. `expected +0 to be 1 // Object.is equality`

## element/hydrate-events.test.ts

- 224: falls back safely when the SSR structure does not match the template. `expected '' to match /did not match the template/`
- 358: falls back cleanly when a static template comment is missing from SSR HTML. `expected '' to match /did not match the template/`
- 383: leaves default jods/html unchanged: static hydrate still skips the first paint. `expected <button></button> to be <button></button> // Object.is equality`

## element/node-render.test.ts

- 239: keeps static hydrate DOM until the first state change, then mounts the Node. `expected null to be <b class="static"></b> // Object.is equality`
- 267: hydrates shadow DOM, then mounts a returned Node on first mutation. `expected null to be <span class="static"></span> // Object.is equality`

## element/onrender.test.ts

- 134 (2 times): stops a loop of writes by an assignment, and works again afterwards. `expected 3 to be 8 // Object.is equality`

## element/static-hydrate.test.ts

- 184: commits when onconnect() sets an attribute. `expected <b class="live"></b> to be <b class="live"></b> // Object.is equality`
- 251: commits when onconnect() assigns a prop. `expected <b class="live"></b> to be <b class="live"></b> // Object.is equality`
- 437: leaves default behavior unchanged when static hydrate is unset. `expected <b class="static"></b> to be null`

## frameworks/preact/useJodsPreact-fine-grained.test.ts

- 487: reads a store with an own Symbol key and re-renders when a string key is added. `expected 2 to be 3 // Object.is equality`

## frameworks/react/react-sync-integration.test.tsx

- 378: cleans up sync when component unmounts. `expected undefined not to be undefined`

## frameworks/react/useJods-fine-grained-next.test.tsx

- 460: reads a store with an own Symbol key and re-renders when a string key is added. `expected 2 to be 3 // Object.is equality`

## frameworks/track-array-keys.test.ts

- 22: does not enumerate an array on every has check while mapping. `Cannot read properties of undefined (reading 'get')`
- 39: sees a deleted index, a filled hole, and a custom key, and not a Symbol key. `Cannot read properties of undefined (reading 'get')`

## history/computed-readers.test.ts

- 125: render() that reads canUndo and canRedo runs once per change and lets go on removal. `expected [ 'false,true', 2 ] to deeply equal [ 'false,true', 1 ]`

## history/in-a-subscriber.test.ts

- 106: a reader of canUndo that throws after a batch() costs no undo step. `expected [Function] to throw an error`

## history/other-tab.test.ts

- 92: a batch() that is open when it arrives stays one step. `expected 3 to be 1 // Object.is equality`

## history/reactive.test.ts

- 418: lets a same-store subscriber read a fresh computed history index on the first write. `expected [ [ +0, +0 ], [ 1, 1 ], [ 1, 1 ] ] to deeply equal [ [ +0, +0 ], [ 1, 1 ], [ 2, 2 ] ]`

## html/hydrate-places.test.ts

- 9: new content stands in front of the space behind the hole. `expected undefined to be true // Object.is equality`
- 18: an element with a new key stands where the old one was. `expected undefined to be true // Object.is equality`
- 29: rows that start with a hole can get rows in front of them. `expected undefined to be true // Object.is equality`
- 39: new content can stand in front of a template that shows nothing. `expected undefined to be true // Object.is equality`
- 47: content in a <foreignObject> is taken over too. `expected undefined to be true // Object.is equality`

## html/hydrate-walk.test.ts

- 25: adopts a primitive hole and keeps the same element on update. `expected undefined to be true // Object.is equality`
- 38: adopts empty and conditional holes, then fills them. `expected undefined to be true // Object.is equality`
- 59: splits static text that HTML parsing merged with a hole. `expected undefined to be true // Object.is equality`
- 71: splits adjacent primitive holes that parsing merged into one text node. `expected undefined to be true // Object.is equality`
- 82: splits keyed-list holes when parsing merged adjacent text. `expected undefined to be true // Object.is equality`
- 95: adopts nested fragments and keyed lists, keeping row identity. `expected undefined to be true // Object.is equality`
- 123: adopts a nested template hole and updates it in place. `expected undefined to be true // Object.is equality`
- 135: strips 4.x SSR comment markers and leaves a clean page. `expected undefined to be true // Object.is equality`
- 151: binds attributes, properties, and events on adopted nodes. `expected undefined to be true // Object.is equality`
- 170: falls back to a fresh render when the SSR structure does not match. `expected undefined to be false // Object.is equality`
- 179: adopts a root hole that starts a nested template. `expected undefined to be true // Object.is equality`
- 191: adopts SVG markup in place. `expected undefined to be true // Object.is equality`
- 211: falls back when an element has unexpected trailing children. `expected undefined to be false // Object.is equality`
- 220: falls back when a keyed list is missing trailing items. `expected undefined to be false // Object.is equality`
- 232: adopts a whitespace-only text hole without leaving an orphan node. `expected undefined to be true // Object.is equality`
- 245: skips inter-element whitespace before a primitive hole in multiline SSR. `expected undefined to be true // Object.is equality`
- 265: falls back when an empty nested template is followed by a missing list item. `expected undefined to be false // Object.is equality`
- 278: falls back on extra children, missing list items, and keeps a whitespace hole. `expected undefined to be false // Object.is equality`
- 308: hydrates multiline primitive holes and falls back on an empty nested template rewind. `expected undefined to be true // Object.is equality`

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

## types/public-exports.test.ts

- 10: jods. `expected [ 'computed', 'flush', …(4) ] to deeply equal [ 'computed', 'isComputed', …(3) ]`

## types/unsubscribe-dispose.test.ts

- 37: lets using dispose subscribe() and onUpdate(). `expected [ Array(1) ] to deeply equal []`
