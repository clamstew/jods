---
"jods": patch
---

If a saved `jods/live` line is damaged, `persist()` keeps a copy under `key.backup`, reports it, and does not write over that line until something changes. A damaged line from another tab is reported and does not throw.
