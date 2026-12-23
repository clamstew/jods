---
"jods": major
---

Reads that depend on which keys exist are now tracked, on the store and on nested objects: `Object.keys()`, `Object.values()`, spread, `for...in`, `in`, `Object.hasOwn()`, and reading a key that is not there yet. Before, a `computed()` or another store's subscriber that did this kept its old answer when a key was added.

What changes for existing code:

- `computed()` that reads `json(store)`, `store.getState()` or a missing key updates when a top-level key is added. One that read a missing key ran up to five times on every read and now caches like any other.
- Setting a new nested key to `undefined` notifies, as it already did at the top level.
- Deleting a nested key no longer runs readers of its sibling keys. A subscriber on another store that only holds the object (`other.a`) and reads nothing from it is not called for that delete, the same as for nested writes.
- A subscriber whose only store read is a missing key is called when that key appears, not on every write. An element that reads a missing key in `render()` repaints when the key is added.
- A deleted top-level key that is added again is listed last, as in a plain object.
- A subscriber that reads an array both directly and through a `computed()` runs once per array method, not twice.
- `history()` lists a deleted top-level key as `{ __removed: 1 }` in `entry.diff`, the form it already used for nested keys.

Two things cost more, because they are now tracked: adding and deleting a nested key (about 1.3 to 2.3 µs), and a `computed()` that loops over a large array (10-30%).

A subscriber on another store that looks up many different missing top-level keys keeps a small entry for each one until it unsubscribes.
