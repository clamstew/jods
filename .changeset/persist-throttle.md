---
"jods": patch
---

fix(persist): `throttleMs` in `jods/persist` saves at that interval during steady writes. It worked as `debounceMs`, so nothing was saved until the writes stopped.
