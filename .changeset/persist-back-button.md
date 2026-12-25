---
"jods": patch
---

After the Back button, a page takes what the next page saved. The browser can show a page again from memory, with its old values, and its next change then removed what the next page had saved. `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist` now look at the storage again when the page comes back, and take what changed there. `jods/persist/local` already did.

Two cases are not solved:

- If someone goes back within about 100 ms after a change, the page can look before the next page has saved. Then it shows the old value, and its next change saves that. With a slow async storage, this can happen later too. `jods/persist/local` does not have this.
- If this page has a change that is not saved yet, for example made while it went away: `session` saves it together with its other old values, so what the next page saved is gone. `indexeddb` keeps the next page's value when both changed the same top-level key.

Also:

- `jods/persist/indexeddb` opens its database again after someone cleared the site data while the page was open. Before, each later save failed.
- An empty text in the storage is no longer reported as an error by `session` and `indexeddb`.
- `session` and `indexeddb` now listen to the page as long as they save. So a store that you never stop stays in memory, about 8 kB for a small one. Call the function that `persist()` returns when you are done with a store.
