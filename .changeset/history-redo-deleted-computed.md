---
"jods": patch
---

`history()` redo and `travelTo()` drop a computed value or method only when that step deleted it. A function added after undo stays. `travelTo()` lands on the requested index across a deleted computed.
