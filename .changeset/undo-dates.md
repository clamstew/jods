---
"jods": patch
---

After an undo, a `Date` in the store is still a `Date`, and a `Map` or `Set` keeps what is in it. Before, `undo()` and `redo()` turned a date into text and a `Map` or `Set` into `{}`. The states in `entries` hold dates as text, as before.
