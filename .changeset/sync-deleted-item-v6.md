---
"jods": major
---

`jods/sync`: a change inside an item that was deleted meanwhile is dropped, so it no longer brings back half of the item.

Before (5.x), delete vs edit could leave a ghost partial item:

```js
// A deletes cards.c while B edits cards.c.title
json(store) // { cards: { c: { title: "b" } } }
```

After (6.0), the delete wins:

```js
json(store) // { cards: {} }
```

**A client that starts without an object no longer gets a partial one from later changes.** Send it the full state first as plain `changes`, or `patch(store, state)` before `sync()`. Half items stay possible until every peer has this version.
