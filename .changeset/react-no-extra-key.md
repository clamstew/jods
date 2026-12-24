---
"jods": patch
---

`useJods()` from `jods/react` no longer adds `_reactContext: true` to your store. The key was saved, synced and shown in `json()`. Data that `persist` saved with an earlier version still has it: remove it once with `delete store._reactContext`.
