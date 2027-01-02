---
"jods": patch
---

Initial store state is now inspected on first use instead of eagerly inside `store()`. Errors from throwing proxies or traps, frozen-object copies, and nested-store linking now happen at the first interaction with the store rather than during `store()`.
