---
"jods": minor
---

Make `jods/history` navigation state reactive. `canBack`, `canForward`, and `currentIndex` (plus `canUndo`, `canRedo`, `index`, and `entries`) update in the same turn as recording, travel, and `clear()`, so `JodsElement.render()`, `computed()`, and `onUpdate()` can track undo/redo without a timer.
