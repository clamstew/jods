---
"jods": patch
---

If inspecting a store's initial state on first use throws, every later interaction retries the inspection. Once it succeeds, the store copies frozen nested objects and links nested stores.
