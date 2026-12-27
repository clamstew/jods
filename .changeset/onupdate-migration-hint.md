---
"jods": patch
---

In development, `onUpdate()` / `subscribe()` warn once when a callback relies on 5.x broad wakes (Slot / MOVED / shallow object reads) that go away in jods 6.0. The warning is only enabled by the development entry.
