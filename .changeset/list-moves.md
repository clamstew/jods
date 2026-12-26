---
"jods": patch
---

Fixes for lists and templates:

- When a list changes its order, the row that has the focus stays where it is in the page, and the others move around it. In Chrome the page no longer jumps to that row when the reader has scrolled away from it.
- As few rows as possible move. When two rows next to each other left their place, nearly all others could move too.
- An empty nested template (`` html`` ``) works again. Since 5.0.0 the next change of that place threw "n.remove is not a function".
- The page no longer stands still when a component at the start or the end of a row takes itself away, for example a dialog that moves to the `<body>`. Such a dialog now always goes when its row does.
- Rows with spaces around them come out in the right order more often after other code, such as a drag library, has moved one.
