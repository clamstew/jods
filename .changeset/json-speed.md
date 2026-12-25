---
"jods": patch
---

`json()` after a change is 1.5 to 5 times as fast as in 5.0.0. For a store with many plain values it is as fast as in 4.10. And `json({ cart: cart.getState() })` works when `cart` has a getter.
