---
"jods": major
---

`history()` now records what each turn of your code wrote, not a full snapshot of the store. One turn is one undo step. Text typed into one field stays one step until a pause or another write.

`entries`, `getEntries()`, `getCurrentIndex()`, and `debug` are gone. Use `canUndo`, `canRedo`, `currentIndex`, `length`, `undo()`, `redo()`, `travelTo()`, `flush()`, `clear()`, and `destroy()`. `length` is the number of steps: `${h.currentIndex} / ${h.length}` shows "3 / 7", and `travelTo(h.length)` goes to the last one.

`undo()` puts back the same `Date`, `Map` or instance of a class that was there. What changes inside of one without a write to the store, such as `date.setDate(1)`, is no step.

A class that extends `History` can no longer replace `undo()` or `redo()`, and TypeScript says so. Assign `h.undo = ...` instead. Text that is pasted is a step of its own.
