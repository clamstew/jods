---
"jods": patch
---

fix(persist): a loaded list no longer gets keys from the default items. If the app starts with `[{ id: 1, pinned: true }]` and the user saved `[{ id: 2 }]`, the reload gave `[{ id: 2, pinned: true }]`. This was in `jods/persist/local`, `/session` and `/indexeddb`, and in `jods/persist` for lists with `computed()` items. Methods on the items stay.
