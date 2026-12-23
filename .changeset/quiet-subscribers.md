---
"jods": patch
---

Writes no longer copy every top-level key when no subscriber takes `(state, previous)`. One write to a 10,000-key store with a subscriber drops from about 5 ms to 2 µs, and stores of ordinary size are 10-30% faster to write. Stores with `computed()` keys are unchanged.

A subscriber counts as taking the state when it has parameters, or reads `arguments`. If yours ignores the state, write it as `() => …`. The React, Remix and React Router hooks now do.
