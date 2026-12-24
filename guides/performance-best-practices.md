# Which Tool When

> One readable default for each job, and the point where a sharper tool pays off

Start with the default in each row. Move to the sharper tool only when the last column describes your app.

| Job | Default | Sharper tool | Switch when |
| --- | --- | --- | --- |
| Show a list | `.map()` inside `html` | `key=${id}` on the row | rows move, or contain inputs or components |
| Large table | one component | one component per row | over 1,000 rows, and cells change several times a second |
| Form | `.value=${s.x}` with `@input` | `name=` fields, read with `FormData` on submit | nothing else needs the draft while the person types |
| Derived value | `computed()` | loop over [`json(store).list`](https://jods.run/api-reference.md) inside it | it has 1,000 rows or more, and the rest of the store changes less often than the list |
| Several writes | plain writes | [`batch(store, fn)`](https://jods.run/batch.md) | `onUpdate` or `history` is listening |
| Undo | [`history(store, { throttleMs: 300 })`](https://jods.run/time-travel-debugging.md) | a separate small store for what can be undone | the store holds over 1,000 objects |
| Save | [`jods/persist/local`](https://jods.run/state-persistence.md) | [`jods/persist`](https://jods.run/storage-adapters.md) | you need an async adapter or validation |

The sizes 1,000 and up are where we measured a difference, not hard limits. If the app feels fast, keep the default.

## Change the thing you mean

This is the one rule to remember. A component renders again only when something it read has changed. Change one value, and only its readers render. Replace the object around it, and everything that reads the object renders.

```js
// With 500 rows on screen, 1 row renders
store.votes[id]++;

// All 500 rows render
store.votes = { ...store.votes, [id]: store.votes[id] + 1 };
```

For arrays, use `push`, `splice` and `items[i].done = true` directly. Copying first, as you would in React, is not needed.

## Several writes in a click handler are already one render

```js
save() {
  form.name = "Pip";
  form.age = 4;
  form.saved = true; // the component renders once
}
```

`batch()` is for listeners that run at once: `onUpdate`, and `history` without `throttleMs`. Without it they run for each write. `sync` already groups writes.

```js
onUpdate(form, sendToServer);

batch(form, () => {
  form.name = "Pip";
  form.age = 4;
}); // sendToServer runs once
```

## Undo by pause, not by key

`history(store)` records every write, so typing "hello" makes five undo steps. With `throttleMs`, it makes one.

```js
const noteHistory = history(note, {
  throttleMs: 300,
});
```

Call `noteHistory.flush()` when a field loses focus to end the step there.

## Do not call `json(store)` in `render()`

`json()` returns a plain snapshot. The component does not notice later changes inside it, so it can stay out of date. Read the store directly, or put the `json()` call in a `computed()`:

```js
store.total = computed(() =>
  json(store).items.reduce((sum, item) => sum + item.price, 0)
);
```

## Still slow?

1. Count the renders: `render() { console.count("row"); … }`. If one change renders many components, look for a copied object or array.
2. If one render is slow, split the busy part into its own component.
3. If the page is long, show fewer rows. No library makes 10,000 visible rows cheap.

See also: [Fine-Grained Reactivity](https://jods.run/fine-grained-reactivity.md) for how tracking works, and [Benchmarks](https://jods.run/benchmarks.md) for measured numbers.
