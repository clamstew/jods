---
"jods": patch
---

`jods/html/hydrate` walks server HTML, strips SSR markers, and then updates with the same single-text-node runtime as `jods/html`. The page stays free of comment markers, and an app that imports both entries pays mainly for the thin walker.
