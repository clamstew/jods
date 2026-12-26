# Written before the tool was built or run (2026-12-26, 17:20 UTC)

The idea is wrong if one of these is true:

1. Of the planted bugs that a general rule could know ("general" in lib/bugs.mjs), it finds fewer than half
2. More than one false alarm per correct app
3. A check of one app takes longer than 2 minutes, so nobody runs it after each change
4. Of bugs that I did not plant myself (the mistakes in bench/agents/broken.mjs, and random mutants), it finds less than a third
   of what the hidden tests find
And jods has no reason to own this if the version without the jods hook finds nearly the same.

The 30 bugs in lib/bugs.mjs were written before the first line of the checker, 22 of them "general", 8 "business".
frozen 17:56:36
version 2 frozen 18:00:42: the random generator of version 1 was broken. Seen by then: the results for P1 and P2
version 3 frozen 18:16:15. Seen by then: P1 to P10, O1 to O4 of my bugs, and 7 of the 12 correct apps of bench/review. Not seen: the other 16 of my bugs, and all 36 of bench/review
3.1 at 18:17:56: a list is not compared with a reload while somebody is still typing in it (a false alarm on two correct apps)
3.2 at 18:20:14: presses each button of a row once, not only by chance. Seen by then in addition: 3.1 missed P1. From here on nothing changes
3.3 at 18:45:18, after the measurement: a typed text that is gone after a third of a second was skipped, not reported. Tried on T5 and three correct apps only
18:51 sample of bench/agents/broken.mjs: 24 of its bugs in a random order (seed 7, work/sample.a and .b), version 3.3, chosen before the run
18:52 the sample ends at the first finding, also if the correct app has it. So the correct versions are checked too, only new findings count, and what ended too early runs again
