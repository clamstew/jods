---
"jods": patch
---

`jods/html` and `jods/html/hydrate` share one template/DOM runtime chunk. Apps that import both pay for the core once (about 2.2 kB gzip less than before). Standalone sizes stay within budget. Public `html` / `render` APIs are unchanged.
