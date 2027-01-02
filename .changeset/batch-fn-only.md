---
"jods": minor
---

`batch(fn)` and `beginBatch()` no longer take a store. One batch covers every store written in it.

Before:

```js
batch(cart, () => {
  cart.items = [];
});
beginBatch(cart);
```

After:

```js
batch(() => {
  cart.items = [];
});
beginBatch();
```
