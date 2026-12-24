---
"jods": patch
---

`jods/sync`: one connection or subscriber that throws no longer stops the others, and the rest of the change is still applied. A server that passes changes on with `throttleMs: 0` sends each change whole, in one message. Messages and `patch()` can no longer set the length of a list or give it a named key: to empty a list, write `list: []`. When a subscriber throws, `patch()` applies the whole change first and then throws that error.
