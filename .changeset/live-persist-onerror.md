---
"jods": patch
---

`persist()` types `onError` as `(error: Error) => void`. `serve()` still types it as `unknown`.
