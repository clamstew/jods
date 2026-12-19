---
"jods": patch
---

Fix stale `computed()` values and duplicate or missing store notifications.

- `computed()` values are now fresh when read inside `batch()`, after array changes such as `push`, `pop`, and `length =`, and after a nested value is replaced with a `computed()`.
- Computeds and subscribers now see nested and top-level deletes of values they read, including a key that is deleted and later added back.
- Store subscribers now run once per write. Before, the first write, and some later writes, could notify twice.
- `json(s)` rebuilds every top-level key that had a nested write, delete, or array change since the previous snapshot, including writes to more than one key and writes inside `batch()`. Unchanged nested keys keep their previous snapshot identity.
- Snapshot intent is taken only from the subscriber parameter list (named parameters, including destructured parameters, rest, and defaults). Body text such as `!=`, `"loading..."`, `"arguments"`, `(x = 1)`, or `...` no longer treats a computed-only subscriber as a whole-store reader.
- Nested writes, including `push` and index assignment, now deliver the same plain structuredClone-safe snapshot as top-level assignment.
- A nested assignment, nested delete, or array mutator on another store inside a subscriber is visible to earlier subscribers on the same notify wave.
- A subscriber that reads another store and writes it (assignment, nested assignment, or `setState`) runs again and sees the value it wrote.
- Subscriber dependencies are re-tracked on every notification. Keys and computeds a subscriber starts reading after a condition flips are picked up, and keys or computeds it stops reading no longer notify it.
- If a subscriber throws, the error is rethrown to the code that made the change, and later subscribers still run.
- `computed()` values that read `store.getState()` or `JSON.stringify(store)` stay fresh after later writes, including nested writes. Store subscribers that call `getState()` are notified on unrelated key changes.
- A saved reference to a top-level array stays attached to the store after mutators, so later changes through that reference update `store`, `json()`, and `getState()`. Nested writes keep the same array or object identity on `store`, `getState()`, and `computed()` reads of that key.
- `history()` records repeated in-place array mutations such as `push`, `pop`, and `splice`, so `back()` can restore the earlier array. A single in-place mutation is still not recorded as its own undo step, matching main: after one `push` on `[1, 2]`, `getEntries()` still has only the initial entry and `back()` leaves `[1, 2, 3]`.
- `json()` rebuilds a nested object after an own property named like an inherited `Object.prototype` property is deleted, including `toString`, `hasOwnProperty`, and `valueOf`.
- `batch()` and `beginBatch()` keep working when state contains a `BigInt` or another value `JSON.stringify` cannot represent. The previous snapshot keeps pre-batch values for shared plain array and object references, including cycles, holes in sparse arrays, symbol keys, null prototypes, and an own `__proto__` property. Getters are not called while that snapshot is copied. If the copy fails, batching is cleared and later notifications still run. A `Date`, `Map`, `Set`, or class instance is not copied, so a subscriber can see its post-batch contents in the previous snapshot.
