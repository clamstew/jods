---
sidebar_position: 5
---

# 🔋 Batch Updates

You rarely need this page. **Several writes are one update already:** `onUpdate`, components, undo and sync hear once, when your code is done.

`batch()` is for code that needs the result in the next line. When it returns, everybody has heard, and the page is drawn:

```js
import { batch } from "jods/batch";

batch(form, () => {
  form.editing = true;
  form.name = "Pip";
});
document.querySelector("input").focus(); // the field is there
```

[`flush()`](./api-reference#flush) after the writes does the same, and is part of `jods` itself.

## Rules

- **The first argument is a store,** not an object inside it. Anything else throws a `TypeError`.
- **`batch()` returns** what your function returns.
- **If your function throws,** the writes made before stay, everybody hears of them, and you get the error.
- **An `async` function** counts only up to its first `await`.
- **A batch inside another one** joins it: everybody hears when the outer one ends.

## Start now, finish later

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch(); // everybody has heard
```

Prefer `batch()`. It also ends when your code throws. `isBatchActive()` tells whether a batch is open. One that is never ended holds nobody back: they hear when your code is done.
