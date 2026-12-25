---
"jods": patch
---

`patch()` ignores a list or other value that is not a plain object, so `patch(store, ["x", "y"])` no longer writes the keys `0` and `1`. `null` and `undefined` were already ignored.

`maxMessageSize` in `jods/sync` is documented as the largest outgoing message, which is what the code checks.

`createCookieStorage` keeps each persist key separately in the cookie. A cookie saved before this change is still read for any key.

Nested writes through `useJods().stores` no longer print `Setting nested property`.
