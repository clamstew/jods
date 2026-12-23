---
"jods": patch
---

`reconcileList` moves only the rows that changed place. Swapping two rows in a 1,000-row list moves 2 DOM nodes instead of 997.
