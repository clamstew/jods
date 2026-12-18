---
"jods": patch
---

Re-track `store.subscribe` dependencies on every notification so conditional reads (and newly accessed keys) notify correctly. Throwing during the initial subscribe call cleans up and no longer leaves a stuck busy/tracking state.
