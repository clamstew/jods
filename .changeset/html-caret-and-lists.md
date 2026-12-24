---
"jods": patch
---

In `jods/html`, the caret stays behind the same letter when `.value` changes in the field someone types in (at the end, it stays at the end), and a render that starts inside another render of the same container waits for it, so lists no longer get duplicate rows. A `key` also works after a comment or text, as `NaN` and in capitals, and a DOM node you move to another hole or row is no longer lost.
