---
"jods": patch
---

Fix `store.batch` so subscribers that only read computed properties are notified once when a dependency is written inside the batch (regression from the #97 nested-roots catch-up filter). Unrelated key/computed trackers stay quiet; batched writes still coalesce to a single notification.
