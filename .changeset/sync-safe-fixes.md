---
"jods": patch
---

`jods/sync`: one connection or subscriber that throws no longer stops the others, and the rest of the change is still applied. A server that passes changes on with `throttleMs: 0` sends each change whole, in one message. Messages can no longer set the length of a list or give it a named key, and the marker objects of a change are no longer stored as data.
