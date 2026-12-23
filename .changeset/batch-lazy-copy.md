---
"jods": minor
---

`batch()` and `beginBatch()` no longer deep-copy the whole store up front. The previous-state copy now happens only before the first nested write in the batch, so batching root-key writes costs the same on small and large stores.

`previous` in a batch is now as cheap as after a plain write, and has the same limits:

- If you keep a `previous` object, later nested writes to the store show in it. Copy it first if you need it later (`structuredClone(previous)`).
- If something else changes an object that this store also holds, such as another store or your own code writing the raw object, `previous` shows the changed value.
- `Object.defineProperty()` on a nested object inside a batch shows in `previous`. Assign instead.
