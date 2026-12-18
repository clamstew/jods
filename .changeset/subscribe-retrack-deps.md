---
"jods": patch
---

Re-track `store.subscribe` dependencies on every notification so conditional reads (and newly accessed keys) notify correctly. Throwing during the initial subscribe call cleans up and no longer leaves a stuck busy/tracking state. `getState()` during a subscriber run marks that subscriber global. Deleted keys stay tombstoned so in-check computeds update after re-add, including revive with `undefined` and `setState`. `subscribe(fn, { skipInitialCall: true })` notifies on later writes. Writes made while a subscriber is running re-notify that subscriber once so clamps and nested `setState` / `batch` updates are observed, without repeating the write more times than a single follow-up.
