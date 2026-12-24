---
"jods": patch
---

fix(persist): `jods/persist` loads a `version` key of your own. It was saved but never loaded, so the next save put the default over it. With the `version` option set, `version` is still the schema version. If your store holds the app's own version as a constant, the saved, older value now replaces it on load: keep it out of the store, or put `"version"` in `denyList`, which now works for this key too.
