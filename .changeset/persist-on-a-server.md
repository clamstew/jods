---
"jods": patch
---

On a server, `persist()` of `jods/persist/local` and `jods/persist/session` does nothing, also with new versions of Node. Node 25 has a `localStorage` and a `sessionStorage` of its own, so both tried to load and save there.
