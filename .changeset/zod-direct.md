---
"jods": major
---

`jods/zod` now checks data in ES modules. `j` and `jod` are Zod's own `z`, with every method and all types (`j.infer<typeof Schema>`). Before, in Node ES modules and in bundled apps they did not find Zod, printed a warning, and accepted everything.

**Breaking:**

- `j` and `jod` are no longer exported from `jods/remix` and `jods/react-router`. Import them from `jods/zod`. Those two entries are about 1 kB smaller.
- Without Zod installed, importing `jods/zod` fails instead of printing a warning.
