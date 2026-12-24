---
"jods": minor
---

New option in `jods/persist/local`: `validate`. It gets the stored data and says if your app can use it, for example `validate: (data) => Array.isArray(data.items)`. When it returns false or throws, nothing is loaded. The store keeps its own values, and the first save copies the old data to `<key>.backup`, unless there is a backup already.
