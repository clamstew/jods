---
"jods": major
---

Add a lazy, connect-scoped `this.signal` AbortSignal getter on `JodsElement`. The signal aborts on disconnect, right after `ondisconnect()`, and a reconnect gets a fresh signal. Reading `this.signal` before connect, inside `build()`, or after disconnect returns an already-aborted signal.

**Breaking:** if your element already has a `signal` of its own, rename it. `this.signal` is now read-only on `JodsElement`, so assigning to it throws, and TypeScript does not let a subclass declare a member with that name. A `static props` key named `signal` still works at runtime.

`jods/element` now uses `Object.hasOwn`, as the store already does: Chrome 93, Firefox 92, Safari 15.4 or later.
