---
"jods": patch
---

A write to a store with many subscribers is faster. With 100 subscribers it is almost 3 times as fast if they read nothing, and 2 times as fast if each one reads a key. A small `batch()` is about 3 times as fast: the first batch no longer makes a store slower. Which subscribers are called, in which order and with which values does not change.
