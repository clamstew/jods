---
"jods": patch
---

Bugs of 5.0 with subscribers that come and go:

- A subscriber could stop hearing of changes inside of what it reads, without an error: when a computed value that reads the whole store lost its last reader for the second time
- A store inside a store kept a record for each subscriber of the outer store that came and went. After 5,000 of them, one write to the inner store took about 500 microseconds instead of 1
- With a store inside a store, a computed value of `json(outer)` could stay old after its last reader went
- A subscriber that read a computed value of `json(inner)` and then wrote to that store could get a TypeError
