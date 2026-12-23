---
"jods": minor
---

Add a lazy, connect-scoped `this.signal` AbortSignal getter on `JodsElement`. The signal aborts on disconnect, and a reconnect gets a fresh signal. Reading `this.signal` before connect, inside `build()`, or after disconnect returns an already-aborted signal.

If your element already sets a `this.signal` of its own, rename it. `this.signal` is now read-only on `JodsElement`, so assigning to it throws. A `static props` key named `signal` still works.
