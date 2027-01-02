---
"jods": patch
---

Speed up store writes, subscriber fan-out, and flush scheduling by skipping primitives in contains(), coalescing flush microtasks, reusing empty read logs, and fast-pathing link(), flush(), ask(), and changed().
