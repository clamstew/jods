---
"jods": minor
---

`useJods` from `jods/react` and `jods/preact` re-renders only when a value the component read has changed, using the same nested-read rule as core: reading `store.user.name` hears a replaced `user` and a changed `name`, and ignores an in-place write to a sibling key. Array `has` and key-set checks follow core's key generation, so a parent `items.map()` stays linear in the number of rows.
