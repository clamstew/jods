---
"jods": patch
---

`jods/persist/local` no longer puts a saved value into a list or an object of your store when it is something else, such as a text from an older version of your app. Your `render()` could break on it. The store keeps its own value, and the first save copies what was stored to `<key>.backup`. A saved `null` is still loaded.
