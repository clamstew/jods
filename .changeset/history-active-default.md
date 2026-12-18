---
"jods": patch
---

Default `jods/history` to `active: true` so production builds record entries and support undo/redo without passing `{ active: true }`. Pass `{ active: false }` to opt out.