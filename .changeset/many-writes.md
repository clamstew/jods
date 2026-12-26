---
"jods": patch
---

Many writes before the next drawing are fast again. When a component shows many rows and each of them changes, 5.0 went through everything that the component had read, for every write. With 4,000 rows that took about 90 ms, now it takes about 10 ms.
