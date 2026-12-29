---
"jods": patch
---

A read of only a Symbol key no longer follows the whole store, and adding or deleting a Symbol key no longer wakes `Object.keys()`, `in`, or a spread. `getState()`, `JSON.stringify()`, and a React `useJods` selector can still react to a Symbol write.
