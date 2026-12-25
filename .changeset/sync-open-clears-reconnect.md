---
"jods": patch
---

`sync()` no longer calls `socket.reconnect()` after a connecting or retrying socket has already opened. A pending reconnect wait is cleared on `"open"`, and `reconnect()` runs only while the socket is still closed.
