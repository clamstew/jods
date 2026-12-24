---
sidebar_position: 2
title: "useJods - The Unified Hook"
description: "Read a store and get its forms with one hook"
---

# useJods

One hook gives you the state, the forms and the loader data of a route:

```tsx
import { useJods } from "jods/remix";
import { todoStore } from "~/jods/todos.jods";

export default function Todos() {
  const { stores, actions, loaderData } = useJods(todoStore, ["add", "remove"]);

  return (
    <>
      <h1>{loaderData.title}</h1>
      <ul>
        {stores.items.map((item: { id: string; text: string }) => (
          <li key={item.id}>
            {item.text}
            <actions.remove.Form>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit">Remove</button>
            </actions.remove.Form>
          </li>
        ))}
      </ul>
      <actions.add.Form>
        <input name="text" />
        <button type="submit">Add</button>
      </actions.add.Form>
    </>
  );
}
```

- **`stores`** is the state, for reading.
- **`actions.add.Form`** sends its fields to the handler `add`. Remix does it without loading the page again. From 4.6 on, a field keeps its text after the form was sent. To empty it after each new item, write `<actions.add.Form key={stores.items.length}>`.
- **`actions.add.fetcher`** tells you how it goes: `fetcher.state` is `"idle"` when nothing is being sent, and `fetcher.data` is what the last form returned.
- **`loaderData`** is what the loader of this route returned.

## Several stores {#-multiple-stores}

```tsx
const { stores, actions } = useJods([userStore, todoStore], {
  user: ["rename"],
  todos: ["add", "remove"],
});

stores.user.name;
<actions.todos.add.Form>…</actions.todos.add.Form>;
```

The names are the `name` of each `defineStore()`, not of your variables.

## Change the state {#-direct-mutations}

**To keep a change,** send a form. The handler saves it on the server.

**For something only this page needs,** such as an open menu, write to the store of the browser:

```tsx
<button onClick={() => uiStore.store.menuOpen = true}>Menu</button>
```

Do not write to `stores` from the hook. `stores.name = "Pip"` changes only a copy, and the page does not follow.

## Only the state, or only a form

`useJodsStore(store)` returns the state, and `useJodsForm(store, "add")` returns `{ Form, fetcher }`. They are what `useJods` uses inside.
