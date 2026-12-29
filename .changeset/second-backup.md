---
"jods": minor
---

Saved data that the app cannot use is kept every time, not only the first time. The first backup stays in `<key>.backup`, the latest one goes to `<key>.backup2`. Before, a second time made no backup, and the next save replaced what was there: for example when a new version of the app rejects the old data with `validate`, months after an earlier backup. This is so in `jods/persist`, `jods/persist/local` and `jods/persist/indexeddb`. `clearPersisted()` removes both.

`jods/persist`: a store that the app changed after `stop()`, such as a reset after a logout, no longer writes over stored data that cannot be read at the moment. Its changes are saved when the storage can be read again, with a backup of what was there.
