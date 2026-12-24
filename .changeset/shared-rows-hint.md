---
"jods": patch
---

In development, a hint in the console when `json()` gives an old value because one object is under two keys of a store, as after `list.selected = list.rows[0]`. It names both places. Keep the id instead: `list.selectedId = row.id`. Published builds do not change.
