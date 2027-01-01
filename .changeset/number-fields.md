---
"jods": patch
---

`.value=${s.n}` in a number field keeps what somebody types while it is that number. Before, `-0.5` became `0.5`, and `1.05` became `15` when something else in the component changed in between.
