---
"jods": patch
---

Undo still works when a write during load loses a same-millisecond tie. `persist()` without `sync()` does not keep every overwritten write. Two tabs that write before the first server answer keep the allowed value when a later write is refused. A refused write after a delete does not bring the old value back.
