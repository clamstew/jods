---
"jods": patch
---

A write to a store with many subscribers is about 3 times faster: 100 subscribers that read nothing took 22 µs, and now take 7 µs. Subscribers that read a key gain about 2 times. jods keeps the list of keys that a subscriber reads when it reads the same ones again. Which subscribers are called, in which order and with which values does not change.
