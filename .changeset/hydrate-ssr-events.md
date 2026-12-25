---
"jods": minor
---

`static hydrate = true` can adopt matching server HTML on connect when the component imports `html` from `jods/html/hydrate`. `@event` handlers attach immediately, and later updates patch those nodes in place so focus stays. A structure mismatch falls back to a fresh render. Apps that keep `jods/html` pay no extra bytes.
