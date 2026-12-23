---
"jods": patch
---

Reuse unchanged parts of the last snapshot in `json()`, `history()` and `sync()`. After one cell changes in a 10,000-row list, `json()` is about 4x faster, a recorded `history()` write about 18x and a `sync()` write about 8x. History entries now share unchanged data, so treat `entry.state` and `entry.diff` as read-only. `entry.diff` now describes exactly the two recorded states: it no longer lists every `computed()` key as added on each entry.
