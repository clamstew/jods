---
"jods": major
---

`onUpdate()` and `subscribe()` now follow only what they read, the same rule as `computed()` and `JodsElement`. A callback that reads nothing still hears of every change. Until 5.x, a subscriber that took a list or an object heard of every write below that root key, even if it never read those nested values. Code that takes `s.rows` and reads a row later, in a timer or after `await`, must read the values it needs during the callback. `json(s)`, `JSON.stringify(s.rows)`, and `s.getState()` still hear of every change in what they copy.
