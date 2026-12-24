# Batch C, idea 2: saving as an append-only log

`node v/rec-log/test.mjs`. No `lib.js`.

Idea: `localStorage` gets one small key per change (records from `rec-diff`). When the log is larger than the snapshot, a new snapshot goes to a second place, and only then the old one and the log are removed. Each value starts with its length, so a cut-off one is seen.
Result: 1,198 B with diff, against 2,984 B for `jods/persist` on top of jods (which has versions, migration, filters, async storage; this has none).
Test: 2,000 fake disks, 6,450 stops at a random storage call (half leave a cut-off value), 807 saves without room. Every load gives a state that was there, never older than the last confirmed save. Removing the old snapshot first makes the test fail.
1,000 rows, 500 edits: 37 kB written instead of 32 MB; 0.02 ms per save instead of 0.18 ms.
Learned: a snapshot of 1,000 rows takes 0.18 ms to write as JSON, so the log only pays from about 10,000 rows, or when a cut-off write matters. A fake disk does not show the real cost of `localStorage` to the disk.
Missing: two tabs on one key lose changes (each tab counts its own log numbers), room for two snapshots is needed at compaction, no real browser run, no versions or migration, a corrupt value of the right length is not seen. `log.state` is the log's own copy: copy it before you change it.
