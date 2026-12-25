---
"jods": minor
---

`jods/persist/local`: two tabs can now change the same list or object at the same time. Someone types in one item, and another tab adds, changes or removes another item: both changes stay. Before, the last save won for the whole top-level key, so the letters or the new item were lost.

If both tabs change the same place, for example the same item, the last save still wins for that top-level key. When jods saves has not changed.
