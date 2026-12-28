---
"jods": major
---

`history()` now records what each turn of your code wrote, not a full snapshot of the store. One turn is one undo step. Text typed into one field stays one step until a pause or another write.

`entries`, `getEntries()`, `getCurrentIndex()`, and `debug` are gone. Use `canUndo`, `canRedo`, `currentIndex`, `undo()`, `redo()`, `travelTo()`, `flush()`, `clear()`, and `destroy()`.
