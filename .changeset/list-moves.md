---
"jods": patch
---

Three fixes for lists and templates:

- When a list changes its order, the row that has the focus stays where it is in the page, and the others move around it. In Chrome the page no longer jumps to that row, also when the reader has scrolled away from it.
- As few rows as possible move. When two rows next to each other left their place, nearly all others could move too.
- An empty nested template (`` html`` ``) works again. Since 5.0.0 the next change of that place threw "n.remove is not a function".
