---
"jods": patch
---

fix(persist): `jods/persist` loads a `version` key of your own. It was saved but never loaded, so the next save put the default over it. With the `version` option set, `version` is still the schema version.
