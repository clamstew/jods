---
"jods": minor
---

Make the `jods/sync` protection options work. Before this release `sensitiveKeys`, `allowPaths` and `validateSchema` were accepted but ignored, and `onPatchReceive` could not block a patch. If you relied on them, blocked values may have been sent and unvalidated changes may have been applied.

- `sensitiveKeys` and `allowPaths` now apply to outgoing and incoming changes, including values inside a parent that is replaced or removed. `*` matches any one key. A number in `sensitiveKeys` blocks every numbered key in that place, because list items move. A number in `allowPaths` allows nothing below the top level: use `*`.
- Don't use `__old`, `__new`, `__added`, `__removed` or `__circular` as data keys. They mark changes in messages, so with path rules set, incoming changes to such keys can be dropped or misread.
- `validateSchema` accepts a function or a schema with `parse()`. Rejected messages are reported through `onError`.
- `onPatchReceive` blocks the patch when it returns `null`, and applies the returned message when it returns one. Returning anything else still applies the patch.
- A throw in `mapFromPatch`, `mapToPatch`, `sanitize` or `onPatchReceive` now stops that message and calls `onError`. Before, the unprocessed changes went through.
- Incoming changes are checked after `mapFromPatch`, so rules use local key names, and `filter` also runs on incoming changes when `allowKeys` is set.
