---
"jods": patch
---

`jods/sync`: a change in a long list always reaches the other side. A message over 1 MB was dropped without a word in the console, for example when the first of 5,000 rows was removed. The next change then reached the wrong row there. There is no limit any more unless you set `maxMessageSize`.
