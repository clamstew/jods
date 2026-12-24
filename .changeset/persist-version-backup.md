---
"jods": patch
---

`jods/persist/local`: when a tab with an older `version` of your app is still open and saves, it no longer deletes what a newer version saved in the meantime. That goes to `<key>.backup` first, unless there is a backup already.
