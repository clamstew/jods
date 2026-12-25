---
"jods": patch
---

`sync(new BroadcastChannel("board"), board)` now sends changes too. Before, it only received them, and said nothing. `syncWithBroadcastChannel(board, "board")` works as before, and also closes the channel when you stop.
