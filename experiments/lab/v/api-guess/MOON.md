# Extra: take what people guess

Every subpath gives everything, `define(name, draw)` takes a function, `persist` and `sync` take their arguments in either order, `computed().value` works, `undo` and `redo` exist.

- The five apps written from memory: 24 fixes today, 1 here (`.key(id)` on a template, which throws with the right line).
- Unfair in the same way as `api-loud`: made after reading the answers. But the answers agree with each other: 5 of 5 wrote `define(name, function)`, 3 of 3 `undo()` and `redo()`, 5 of 5 `@event`, `.prop` and plain arrays.
- Table app 11,529 B gzip, 1.4 kB more, because these patches of `History` and `html` run on import, so history cannot be shaken out. Written inside the library it would be the size of `api-app`.
- Correct (250 programs).
- Two orders for one function is harder to read and to type than one good order. `persist(key, store)` was guessed twice, `(store, key)` once, `(storage, store, { key })` twice: no order wins.
