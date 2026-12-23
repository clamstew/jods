---
"jods": major
---

Internal helpers are no longer public. If you used one, this is what to do:

| Removed | From | Use instead |
| --- | --- | --- |
| `isBatchActive` | `jods` | the same function from `jods/batch` |
| `createSignal`, `getCurrentSubscriber`, `setCurrentSubscriber`, `markComputedDirty`, `markAllComputedDirty`, `COMPUTED_SYMBOL`, `COMPUTED_IS_DIRTY` | `jods` | nothing; they were internal |
| `saveStateToStorage`, `loadDataAsync`, `loadDataSync`, `shouldPersistProperty`, `applySecurityFiltering`, `filterNestedObject`, `_INTERNAL_PERSIST_SYMBOL_DO_NOT_USE_DIRECTLY` | `jods/persist`, `jods/react-router`, `jods/remix` | `persist()` and its options |
| `JodsCore` | `jods/react-router`, `jods/remix` | the named exports |
| the `options` argument and `StoreContextOptions` type | `store()` | leave it out; it did nothing |
| the `batchName` argument | `batch()`, `beginBatch()` | leave it out; it did nothing |
