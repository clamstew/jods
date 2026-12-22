---
"jods": minor
---

Add a lazy, connect-scoped `this.signal` AbortSignal getter on `JodsElement`. The signal aborts on disconnect, and a reconnect gets a fresh signal. Reading `this.signal` before connect, inside `build()`, or after disconnect returns an already-aborted signal. `jods/element` is 2.04 kB gzip.
