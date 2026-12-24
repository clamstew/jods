---
"jods": minor
---

`jods/history` has better names: `undo()`, `redo()`, `canUndo` and `canRedo` replace `back()`, `forward()`, `canBack` and `canForward`. The old names still work the same way. They are marked as deprecated and go away in 5.0.

If you write your own `IHistory` in TypeScript, for example a mock in a test, add the four new names.
