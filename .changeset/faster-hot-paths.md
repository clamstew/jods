---
"jods": patch
---

Faster store reads and writes: a write with one subscriber is about 1.5x faster, nested writes about 2x, and one write in a 1,000-row store where every row has a subscriber about 2.4x. Also fixes a subscriber that unsubscribed itself mid-run leaving a tracked key behind, and a stale nested read when two stores share one object.
