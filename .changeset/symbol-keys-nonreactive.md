---
"jods": patch
---

A read of only a user-defined Symbol key no longer follows the whole store, and adding or deleting a Symbol key no longer wakes `Object.keys()`, `in`, or a spread. A later `onUpdate()` run that reads only a user Symbol tracks nothing, the same way `computed()` does. `String(state)` and well-known Symbol reads, including `Symbol.toPrimitive`, `Symbol.toStringTag`, and `Symbol.iterator`, still follow the whole store. `getState()`, `JSON.stringify()`, and a React `useJods` selector can still react to a Symbol write. The size caps for `{ store }`, the full main entry, `{ store }` with history, `jods/react`, and `jods/preact` are raised to fit this change.
