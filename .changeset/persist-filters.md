---
"jods": major
---

Fix the `jods/persist` filters for nested data.

- `sensitiveKeys`, `denyList` and `NEVER_PERSIST` now apply inside arrays. Before, the `password` in `users: [{ password }]` was saved.
- `allowList: ["preferences"]` keeps the whole object. Before, it saved `preferences` as `{}`, so its contents were lost on reload.
- `allowList: ["user.name"]` keeps only objects and lists on the way to `name`. A plain value stored in `user` is no longer saved.
- `*` in a path stands for one level: any object key or array item. A number picks an object key, or any array item.
- **Breaking:** `allowList` paths and `persistenceFilter` also apply inside arrays. A filter that lists the keys to keep must check `path` too, or it empties array items.
- Filters run once per save instead of on every write, and a filter that throws is reported through `onError`.
- `persist()` with `version` no longer adds `version` to `json(store)`.
- A subscriber that throws while stored data is loading no longer stops the rest from loading. The error goes to `onError`.
