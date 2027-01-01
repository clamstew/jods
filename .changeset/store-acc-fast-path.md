---
"jods": patch
---

Store reads and writes of plain own properties skip descriptor lookups. This is not a public API change. A getter or setter added with `Object.defineProperty` on the raw object after the store has wrapped it is outside that fast path: add it through the proxy, or before wrapping.
