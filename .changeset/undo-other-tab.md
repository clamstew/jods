---
"jods": patch
---

Undo with `jods/persist/local`: a change from another tab is now one step in `jods/history`. Before, each top-level key was a step of its own, so one `undo()` could bring back an old `nextId` and keep the item that used it.
