---
"jods": patch
---

Fix `store.subscribe()` so whole-store / root-key subscribers are notified on in-place nested writes (and deep deletes / nested array mutations), without cloning parent objects up the chain. Nested notify uses a shared snapshot path (no per-subscriber proxy spread) so the deep-write bench stays competitive while keeping #72 semantics. Tracking: #68 / #72.
