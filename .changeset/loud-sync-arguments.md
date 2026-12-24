---
"jods": major
---

- `sync(store, socket)` and `syncWithBroadcastChannel("name", store)` throw and name the right order. `sync` used to sync nothing, without a word.
- `sync()` uses `throttleMs`, as its docs said. It was ignored. `jods/stream` takes `throttleMs` too. `throttle` still works in both and is deprecated.
- `sync(new WebSocket(url), store)` type-checks.
- New: `history.flush()` ends the current undo step when you use `throttleMs`, for example on blur.
- `sync()` no longer calls a `patchState()` method if the store has one. It was never documented.
- A data channel that is still connecting, or has closed, no longer counts as open.
- A step that `history` was still waiting to record is recorded as subscribers saw it, also when that happens inside `batch()`.
- A socket with neither `addEventListener` nor `onmessage` throws. It used to receive nothing.
