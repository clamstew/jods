# Batch C, idea 3: whole new arrays become minimal records

`node v/rec-diff/test.mjs`. This folder has no `lib.js` (the module is not a page library), so `lab.mjs` cannot run it.

Idea: `diff(before, after)` on two plain snapshots matches rows by `id`; `apply` and `invert` are the other half. The other `rec-*` folders use it as their core.
Result: 633 B for diff, 900 B with apply, invert and `assign(s, key, next)`. 3,000 random pairs: apply and invert are right. 1 changed row of 1,000: 1 record.
Learned: with one `computed` per row, replacing the list runs 1,000 of 1,000 again and `assign` runs 1. With `subscribe` or `onUpdate` readers nothing is saved: all 1,000 run either way, because those depend on the root key only. It also saves row identity: `map` over a snapshot (`json(s).items.map`) replaces all 1,000 rows, `assign` none.
A docs mistake found on the way: `fine-grained-reactivity.md` says `store.subscribe((state) => state.nested.deeply.value)` "only tracks nested.deeply.value". It runs for every write to the store, and without the parameter for every write below `nested`. Only `computed` is that exact.

When is it wrong?
- No `id`, or two rows with one `id`: falls back to replacing the whole list. Correct, not minimal.
- Index as id: right data, wrong meaning. Removing the first row is "last row removed, all others edited".
- A temporary id that gets a real one (or 1 becomes "1"): remove plus insert, the row loses its identity.
- The array was made from an old copy: a change that came in between is reverted, as with plain assignment. It is only right when diffed against the array the code started from, which `s.items = x` does not know.
Missing: Date, Map, computed values, `id` under another name, two lists that share a row object.
