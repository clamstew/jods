---
"jods": minor
---

Fix writes that `jods/sync` lost.

- A local write waiting for the throttle is still sent when a remote patch arrives first.
- `batchUpdates` sends every change inside a nested object, not only the last one, and sends the latest values.
- Writes made while the socket is closed are sent when it opens. A message that `send` rejects is tried again with the next write.
- Removing and adding list items at the same time no longer leaves holes, in `patch()` too: an index past the end adds at the end.
- A change that `filter` rejects is skipped. Before, it held back every later change.
