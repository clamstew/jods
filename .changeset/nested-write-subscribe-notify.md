---
"jods": patch
---

Fix `store.subscribe()` so whole-store / root-key subscribers are notified on in-place nested writes (and deep deletes / nested array mutations), without cloning parent objects up the chain. Matches documented global-subscriber behavior and aligns the deep-write notify path with Valtio-style whole-store listeners (#72).
