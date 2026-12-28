# Which Tool When

> One readable default for each job, and the point where a sharper tool pays off

Start with the default in each row. Move to the sharper tool only when the last column describes your app.

| Job | Default | Sharper tool | Switch when |
| --- | --- | --- | --- |
| Show a list | `.map()` inside `html` | `key=${id}` on the row | rows move, or contain inputs or components |
| Large table | one component | [one component per row](#rows) | over 1,000 rows, and cells change several times a second |
| Live data | nothing special | [draw once per frame](#live) | hundreds of messages a second change a long list |
| Form | `.value=${s.x}` with `@input` | [`name=` fields](https://jods.run/guides/web-components.md#form-fields), read on submit | nothing else needs the draft while the person types |
| Derived value | `computed()` | loop over [`json(store).list`](https://jods.run/api-reference.md) inside it | it has 1,000 rows or more, and the rest of the store changes less often than the list |
| Several writes | plain writes | [`batch(store, fn)`](https://jods.run/batch.md) | `onUpdate` or `history` is listening |
| Undo | [`history(store)`](https://jods.run/time-travel-debugging.md) | a separate small store for what can be undone | the store holds over 1,000 objects |
| Save | [`jods/persist/local`](https://jods.run/state-persistence.md) | [`jods/persist`](https://jods.run/storage-adapters.md) | you save on a server, or need nested keys |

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

## One component per row {#rows}

With `.map()`, one change runs the code of every row again, and writes only what differs. That is fine for most lists. When single rows change all the time, make each row its own component:

```js
const app = store({ todos: [{ id: 1, title: "Bury acorns", done: false }] });

class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
      ${todo.title}
    `;
  }
}
TodoRow.define("todo-row");

class TodoList extends JodsElement {
  render() {
    return html`${app.todos.map(
      todo => html`<todo-row key=${todo.id} .todo=${todo}></todo-row>`
    )}`;
  }
}
TodoList.define("todo-list");
```

Your own elements stand side by side by default, so add `todo-row { display: block; }` to your CSS.

Give the row the object itself (`.todo=${todo}`). A change to `todo.done` now renders that one row.

- **The price:** drawing 1,000 rows takes up to a third longer, and needs more memory. See [Benchmarks](https://jods.run/benchmarks.md#page)
- **In a `<table>`** give the row `display: table-row` in your CSS, or its cells do not line up

## Hundreds of changes a second {#live}

A component draws after each message. When more come in than a screen can show, let it draw once per frame:

```js
class StockTable extends JodsElement {
  update() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      super.update();
    });
  }
  render() {
    return html`${stocks.list.map(stock => html`<p key=${stock.id}>${stock.name} ${stock.price}</p>`)}`;
  }
}
```

With 1,000 rows, and one of them changed by each message, a page took 1,400 messages a second without this and 68,000 with it (Chrome, jods 5.2.1). For most pages the default is fast enough.

If the messages come in through [`stream()`](https://jods.run/streaming.md), `throttleMs: 200` there does the same job.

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
form.subscribe(sendToServer, { skipInitialCall: true });

batch(form, () => {
  form.name = "Pip";
  form.age = 4;
}); // sendToServer runs once
```

`onUpdate(form, sendToServer)` would also run once at the start, and send a request when the page loads.

## Undo words, not single letters {#undo}

`history(note)` is enough: what someone types into a field is one undo step, until a pause of a second or another change. Before 4.7, each letter is a step.

For values that change by themselves, such as an answer that arrives in parts, join the changes within 300 ms:

```js
const chatHistory = history(chat, { throttleMs: 300 });
```

## Do not call `json(store)` in `render()`

It reads everything, so the component renders after every change to the store, also to keys that it does not show. Before 5.0, it does not follow the store at all and can stay out of date. Read the store directly, or put the `json()` call in a `computed()`. Then the component renders only when the result changes:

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
