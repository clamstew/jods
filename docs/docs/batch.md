---
sidebar_position: 5
---

# 🔋 Batch Updates

`batch()` holds store subscriber calls until the callback returns, so `onUpdate` runs once for several writes. [`history`](./time-travel-debugging) already records one undo step per turn. To group writes across turns into one undo step, use `history(store, { throttleMs })`.

```js
import { onUpdate, store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });
onUpdate(user, () => console.log(user.first, user.last));

batch(user, () => {
  user.first = "Dewey";
  user.last = "Pond";
}); // logs "Dewey Pond" once
```

## Do you need it?

Often not. Components, `useJods` in one event handler, `persist` and `sync` already group several writes. Use `batch()` when:

- an `onUpdate` callback should not see a half-finished change

Inside the batch, reads and `computed()` values are already up to date.

## Several writes in one turn

One turn is already one undo step, with or without `batch()`. Here `batch()` only keeps subscribers from seeing a half move:

```js
import { history } from "jods/history";

const boardHistory = history(board);

function moveCard(card, from, to) {
  batch(board, () => {
    from.cards.splice(from.cards.indexOf(card), 1);
    to.cards.push(card);
  });
}

boardHistory.undo(); // the card is back in its first list
```

## Start now, finish later

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch();
```

Prefer `batch()`. It also ends when your code throws. `isBatchActive()` tells whether a batch is open.

## Rules

- **The first argument is the store itself,** not an object inside it. Anything else throws a `TypeError`.
- **`batch()` returns** what your function returns.
- **The function must not be `async`.** The batch ends at the first `await`.
- **If your function throws,** the writes made before stay, readers are told, and you get the error.
- **A batch inside another one** on the same store joins it: readers are told when the outer one ends.
- **Each store has its own batch.** Writes to another store are told at once.
