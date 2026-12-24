---
"jods": patch
---

A `computed()` that reads a history, such as `computed(() => counterHistory.canUndo)`, is right again after each change. Before, it kept its old value when nothing was subscribed to it.
