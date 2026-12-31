---
"jods": patch
---

A row that `splice()`, `pop()` or `shift()` took out of a list is still a part of the store: it can be changed and put back, for example when a card moves to another column. Before, the page showed that change, but `json()`, undo and saving did not have it.

```js
const [card] = board.cards.splice(0, 1);
card.column = "done"; // was missing after a reload
board.cards.splice(3, 0, card);
```

What these three give out is not the plain object any more that you once put in, just as `board.cards[0]` never was. So compare an `id` instead of `===`, and take `json(card)` for `structuredClone()` and `postMessage()`.
