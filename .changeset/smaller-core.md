---
"jods": patch
---

Smaller files: an app with `store`, `jods/element` and `jods/html` loads about 0.6 kB less JavaScript (gzip). The published files now use ES2022 syntax. jods already needed an ES2022 browser, because it calls `Object.hasOwn()`.
