---
sidebar_position: 2
title: "useJods - El hook unificado"
description: "Lee un store y obtén sus formularios con un solo hook"
---

# useJods

Un solo hook te da el estado, los formularios y los datos del loader de una ruta:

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

- **`stores`** es el estado, para leer.
- **`actions.add.Form`** envía sus campos al manejador `add`. Remix lo hace sin recargar la página. Desde la 4.6, un campo conserva su texto después de enviar el formulario. Para vaciarlo con cada elemento nuevo, escribe `<actions.add.Form key={stores.items.length}>`.
- **`actions.add.fetcher`** te dice cómo va: `fetcher.state` es `"idle"` cuando no se envía nada, y `fetcher.data` es lo que devolvió el último formulario.
- **`loaderData`** es lo que devolvió el loader de esta ruta.

## Varios stores {#-multiple-stores}

```tsx
const { stores, actions } = useJods([userStore, todoStore], {
  user: ["rename"],
  todos: ["add", "remove"],
});

stores.user.name;
<actions.todos.add.Form>…</actions.todos.add.Form>;
```

Los nombres son el `name` de cada `defineStore()`, no los de tus variables.

## Cambiar el estado {#-direct-mutations}

**Para conservar un cambio,** envía un formulario. El manejador lo guarda en el servidor.

**Para algo que solo necesita esta página,** como un menú abierto, escribe en el store del navegador:

```tsx
<button onClick={() => uiStore.store.menuOpen = true}>Menu</button>
```

No escribas en el `stores` del hook. `stores.name = "Pip"` solo cambia una copia, y la página no lo sigue.

## Solo el estado, o solo un formulario

`useJodsStore(store)` devuelve el estado, y `useJodsForm(store, "add")` devuelve `{ Form, fetcher }`. Son lo que `useJods` usa por dentro.
