---
"jods": patch
---

Fix stacked review findings: single notify for nested/array/setState writes, advance snapshots before signal delivery so in-subscriber writes and throws stay consistent, allow writes during batch flush to notify, restore nested `__isProxy` `in` checks, drop cyclic parent-version walks, store raw values in setState, and keep computed-on-plain-key assignment working with settable setters.
