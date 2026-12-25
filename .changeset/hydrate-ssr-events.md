---
"jods": minor
---

`static hydrate = true` now adopts matching server HTML on connect, attaches `@event` handlers immediately, and patches those nodes in place so focus stays. A structure mismatch falls back to a fresh render.
