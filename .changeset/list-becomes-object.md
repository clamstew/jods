---
"jods": patch
---

`jods/sync`: a list that becomes an object, or an object that becomes a list, now arrives as it is. Before, `{ x: 1 }` in the place of a list arrived as `[]`, and `[7, 1]` in the place of `{}` as `{ 0: 7, 1: 1 }`. The side that makes the change needs this version; the other side can be older.

`diff()` now gives `{ __old, __new }` for such a value, as for every other new value. Before, it listed the keys of both.
