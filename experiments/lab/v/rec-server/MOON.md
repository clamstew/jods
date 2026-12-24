# Batch C, idea 5: a server puts all changes in one order

`node v/rec-server/test.mjs`. No `lib.js`.

Idea: no merge rules. The server numbers the changes. A client keeps the server's state and shows it with its own waiting changes on top. When something comes in, the own changes are written again on the new state.
Result: client 1,161 B (1,314 B with the part that writes into the store), server 575 B. 1,000 runs, 3 clients, one late, any order, 9,816 messages lost, every third run with a server that refuses some changes: all equal the server.
What people see when their change loses: their own value until the other one arrives, then one jump to the other value. No going back and forth. A refused change disappears with the next message. When the other person deleted the row, the typed text goes with it, without a word: the client should tell the app ("your change to row 7 had no place"), and does not.
Learned: 600 B less than last-writer-wins without a server, no clocks, no kept removed rows, and it can refuse. A foreign change with 1,000 rows costs 0.36 ms, because `patch` copies only the way to the change (`patch.js`, also the base for time travel).
Missing: "lost" callback, saving the waiting changes across a reload (client name and number must survive too), a real server with a disk, access rules per client.
