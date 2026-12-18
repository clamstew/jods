---
"jods": patch
---

Fix stale `computed()` values and duplicate or missing store notifications.

- `computed()` values are now fresh when read inside `batch()`, after array changes such as `push`, `pop`, and `length =`, and after a nested value is replaced with a `computed()`.
- Computeds and subscribers now see nested and top-level deletes of values they read, including a key that is deleted and later added back.
- Store subscribers now run once per write. Before, the first write, and some later writes, could notify twice.
- `json(s)` read inside a subscriber now reflects nested writes, deletes, and array changes.
- Snapshot intent is taken only from the subscriber parameter list (named parameters, rest, and defaults). Body text such as `!=`, `"loading..."`, or `"arguments"` no longer treats a computed-only subscriber as a whole-store reader.
- Nested writes, including `push` and index assignment, now deliver the same plain structuredClone-safe snapshot as top-level assignment.
- A nested assignment, nested delete, or array mutator on another store inside a subscriber is visible to earlier subscribers on the same notify wave.
- A subscriber that reads another store and writes it (assignment, nested assignment, or `setState`) runs again and sees the value it wrote.
- Subscriber dependencies are re-tracked on every notification. Keys and computeds a subscriber starts reading after a condition flips are picked up, and keys or computeds it stops reading no longer notify it.
- If a subscriber throws, the error still reaches the code that made the change. Later subscribers still run after array mutations, `batch()`, top-level deletes, nested deletes, and new top-level keys. After `setState`, later subscribers do not run. After a plain assignment to an existing top-level or nested path, later subscribers that read that same path do not run, and later snapshot or whole-store subscribers also do not run if an earlier path subscriber threw.
- `computed()` values that read `store.getState()` or `JSON.stringify(store)` stay fresh after later writes. Store subscribers that call `getState()` are notified on unrelated key changes.
