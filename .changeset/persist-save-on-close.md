---
"jods": minor
---

`jods/persist`, `jods/persist/local` and `jods/persist/session` save a waiting write when the page closes. It used to be lost if the tab closed within `debounceMs` of the write. Asynchronous storage, such as IndexedDB, may still not finish in time.

`usePersist` from `jods/preact` no longer looks for test mocks at run time or hides hook errors.

A component that uses `usePersist` or `useClientPersist` with asynchronous storage stops saving when it unmounts before the stored data has loaded.
