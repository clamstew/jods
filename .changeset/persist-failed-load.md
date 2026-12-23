---
"jods": major
---

Stop `jods/persist` from replacing stored data it could not load. Before, a cut-off value, a throwing `migrate` or one failed API response made it save the store's defaults over the user's data within 100 ms.

- A value that fails to load stays in storage. It is copied to `<key>.backup` before the app's first save, also in `jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb`.
- **Breaking:** nothing is written on first load any more, only after the app changes the store or when loading changed the value. This also stops a second tab from undoing the first tab's edit.
- **Breaking:** `createAPIStorage`, `createEncryptedStorage` and `createFallbackStorage` throw when a read fails, instead of returning `null`. `persist()` passes the error to `onError`.
- `clearPersisted()` also removes the backup.
- `createFallbackStorage` no longer writes to a storage it could not read. It uses the next one, so it never replaces newer data.
