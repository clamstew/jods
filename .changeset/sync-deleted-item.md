---
"jods": minor
---

`jods/sync`: a change inside an item that was deleted meanwhile is dropped, so it no longer brings back half of the item. **A client that starts without an object no longer gets a partial one from later changes.** Send it the full state first. Half items stay possible until every peer has this version.

Messages can no longer set the length of a list, empty list slots arrive as `null`, a server that relays with `throttleMs: 0` passes each change on whole, and a subscriber that throws no longer stops the rest of a change.
