---
"jods": minor
---

Undo: what someone types into a field is now one step in `jods/history`, without an option. So `` @input=${e => item.name = e.target.value} `` with `history(list)` is enough for "undo the new name". The step ends after a pause of a second, or when anything else is written: another field, a button, another tab, sync. Deleting or replacing more than one letter at once begins a new step, so the text before it can come back. Clicks, checkboxes, sliders and lists to choose from stay one step each, and `throttleMs` works as before. For one step per letter, as in 4.6, call `flush()` after each write.
