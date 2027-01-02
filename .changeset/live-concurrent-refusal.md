---
"jods": patch
---

An allowed write stays when a concurrent later write is refused. The earlier change is kept until the server has decided about the later one, and it is sent again if that later write is refused.
