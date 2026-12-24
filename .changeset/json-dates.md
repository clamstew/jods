---
"jods": patch
---

fix(json): `json()` gives a `Date` as an ISO string, as `JSON.stringify()` does. It gave `{}`, so `jods/persist` saved every date as `{}` and `jods/sync` sent it that way. `jods/sync` did not notice when a date changed; now it sends the change, and the date arrives as a string.
