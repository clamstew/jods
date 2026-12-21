---
"jods": minor
---

Make `jods/history` navigation state reactive. `canBack`, `canForward`, `currentIndex`, and `entries` update in the same turn as recording, travel, and `clear()`, so `JodsElement.render()`, `computed()`, and `onUpdate()` can track undo/redo without a timer. `entries` and `getEntries()` return the live entry array.
