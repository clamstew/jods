---
"jods": patch
---

`jods/persist/local` and `jods/sync`: a list no longer loses an item after `board.current = board.tasks[0]`. When another tab, or somebody else, chose another task, that task was written into the first one, because it is the same object. The next save then removed the first task for everybody. Now `current` becomes the task that was chosen there, and the list stays right. Each task keeps its methods, getters and computed values, also when the other side sorts the list or deletes the chosen task.

`jods/sync` leaves out methods, as JSON does. A method of a new item arrived on the other side as an empty object.
