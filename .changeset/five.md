---
"jods": major
---

A new core: a row on a page takes less than a third of the memory, and `store`, `jods/element` and `jods/html` together are about 10% smaller.

What to change ([Upgrading](https://jods.run/upgrading)):

- The function given to `onUpdate()` and `subscribe()` gets no arguments. Read from the store, also where the state was only passed on: `JSON.stringify(state)` would be `undefined` now, without an error. To compare, keep the last `json()`
- `store.setState({ ... })` is gone. Write the keys, or `batch(store, () => Object.assign(store, { ... }))`. Leave out `computed()` keys: writing one throws
- `back()`, `forward()`, `canBack` and `canForward` of `jods/history` are gone: `undo()`, `redo()`, `canUndo` and `canRedo`
- `jods/remix` and `jods/react-router` are gone. Use a plain `store()` next to your loaders and actions: [React Router and Remix](https://jods.run/guides/remix-react-router)
- The same function subscribed twice runs twice
- `key=${...}` on an element inside other markup makes that element again when the key changes
- `json(store)` and `store.getState()` in `render()` follow the store
- What listens to a store, such as `history` and `jods/persist/local`, also hears of changes in a store inside it

New: a getter in a store (`get total() { ... }`) stays up to date, one object in two places of a store stays one object, and `value=${...}` works on a `<textarea>` and a `<select>`.
