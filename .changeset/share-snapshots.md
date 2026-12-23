---
"jods": patch
---

Reuse unchanged parts of the last snapshot in `json()`, `history()` and `sync()`. After one cell changes in a 10,000-row list, `json()` is about 2x faster and a recorded `history()` write about 7x; `sync()` writes gain too. Replacing a whole array with different rows makes the next `json()` 20-70% slower. History entries now share unchanged data, so treat `entry.state` and `entry.diff` as read-only. `entry.diff` now describes exactly the two recorded states: it no longer lists every `computed()` key as added on each entry.
