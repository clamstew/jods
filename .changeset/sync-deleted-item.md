---
"jods": patch
---

`jods/sync`: a change to an item that was deleted meanwhile no longer brings back half of it, so load the same state on both sides before you sync. Messages can no longer set the length of a list, empty list slots arrive as `null`, and a server that relays with `throttleMs: 0` passes each change on whole.
