---
"jods": minor
---

`jods/persist/local`: two tabs can now change the same list or object at the same time. Someone types in one item, and another tab adds, changes or removes another item: both changes stay. Before, the last save won for the whole top-level key, so the letters or the new item were lost.

If both tabs change the same place, the last save still wins for that top-level key. Items are compared by their place in the list, so this is also so when one tab adds, removes or moves an item in front of the one that the other changes, and when both tabs make an item with the same new `id`. When jods saves has not changed.
