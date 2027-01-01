---
"jods": minor
---

`persist()` can call `onSave` after a save that worked, next to `onError`. A throw from `onSave` is not a failed save: the error goes to the console, and `onError` is not called. After the Back button, `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist` look at storage once more 200 ms later, so a Back within about 100 ms after a change still sees what the next page saved.

Before:

```js
const saving = store({ failed: false });
settings.subscribe(() => (saving.failed = false));
persist(settings, "settings", { onError: () => (saving.failed = true) });
```

After:

```js
persist(settings, "settings", {
  onError: () => (page.warning = "Not saved"),
  onSave: () => (page.warning = ""),
});
```
