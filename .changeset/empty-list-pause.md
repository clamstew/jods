---
"jods": patch
---

A subscriber or component that reads nothing for a while (`if (applying) return;`) hears of changes in rows that came into an empty list meanwhile.
