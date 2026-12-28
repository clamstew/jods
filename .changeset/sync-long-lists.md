---
"jods": patch
---

`jods/sync`: messages have no size limit any more, unless you set `maxMessageSize`. Before, a message over 1 MB was dropped (jods counts 2 bytes for each character), and only `onError` heard of it. Removing the first of 5,000 rows was enough, and the next change then reached the wrong row on the other side. If you set `maxMessageSize`, for example to `100 * 1024` as an older page of the docs did, or if your server has a limit of its own, a large change is still lost. [What sync guarantees](https://jods.run/sync/api-reference#guarantees) says what to do.
