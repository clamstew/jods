---
"jods": major
---

A new core: a row on a page takes less than a third of the memory, and `store`, `jods/element` and `jods/html` together are about 10% smaller.

What to change ([Upgrading](https://jods.run/upgrading)):

- The function given to `onUpdate()` and `subscribe()` gets no arguments. Read from the store. To compare, keep the last `json()`
- `store.setState({ ... })` is gone. Write the keys, or `batch(store, () => Object.assign(store, { ... }))`
- `back()`, `forward()`, `canBack` and `canForward` of `jods/history` are gone: `undo()`, `redo()`, `canUndo` and `canRedo`
- The same function subscribed twice runs twice
- `key=${...}` on an element inside other markup makes that element again when the key changes
- `json(store)` in `render()` follows the store
- What listens to a store also hears of changes in a store inside it

New: one object in two places of a store stays one object, and `value=${...}` works on a `<textarea>`.
