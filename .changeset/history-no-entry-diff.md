---
"jods": major
---

`history()` entries no longer include `diff`. Each entry is `{ state, timestamp }`. When you need what changed between two steps, call `diff(prev.state, entry.state)` from `jods/diff`.

`diff` and `DiffResult` are no longer exported from the root `jods` entry (or from `jods/react` / `jods/preact`). Import them from `jods/diff`.
