---
"jods": major
---

Move batching off the store proxy onto optional `jods/batch` (v3 breaking change). `store.batch`, `store.beginBatch`, and `store.commitBatch` are removed. Import `batch`, `beginBatch`, `commitBatch`, and `isBatchActive` from `jods/batch`. `{ store }` no longer includes the batch runtime.

```js
// before
userStore.batch(() => {
  userStore.name = "Ada";
  userStore.age = 36;
});

// after
import { batch } from "jods/batch";
batch(userStore, () => {
  userStore.name = "Ada";
  userStore.age = 36;
});
```

Manual batches use `beginBatch(store)` and `commitBatch()` from the same entry.
