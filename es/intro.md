# 🐿️ 🦆 Introducción a jods

> **jods es una abstracción de Web Components con un store real.** Tu estado es un objeto normal de JavaScript. Cámbialo y se actualiza cada componente que lo muestra.

Una lista de tareas. Se guarda en el dispositivo, y deshacer solo quita lo que se hizo en esta página.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
import { persist } from "jods/live";

const todos = store({
  items: [],
  left: computed(
    () =>
      todos.items.filter(
        (todo) => !todo.done,
      ).length,
  ),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own
// store, so it is not saved and
// makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  const id = crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random()
        .toString(36)
        .slice(2);
  todos.items.push({
    id,
    text,
    done: false,
  });
  form.text = "";
}

class TodoApp extends JodsElement {
  render() {
    return html`
      <input
        .value=${form.text}
        @input=${(event) =>
          (form.text =
            event.target.value)}
        @keydown=${(event) =>
          event.key === "Enter" &&
          add()}
      />
      <button
        type="button"
        @click=${add}
      >Add</button>
      <ul>
        ${todos.items.map(
          (todo) => html`
            <li key=${todo.id}>
              <label>
                <input
                  type="checkbox"
                  .checked=${todo.done}
                  @change=${() =>
                    (todo.done =
                      !todo.done)}
                />
                ${todo.text}
              </label>
              <button
                type="button"
                @click=${() =>
                  (todos.items =
                    todos.items.filter(
                      (item) =>
                        item.id !==
                        todo.id,
                    ))}
              >Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${todos.left} left</p>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canUndo
        }
        @click=${todosHistory.undo}
      >Undo</button>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canRedo
        }
        @click=${todosHistory.redo}
      >Redo</button>
    `;
  }
}
TodoApp.define("todo-app");
```

```html
<todo-app></todo-app>
```

Eso es una aplicación completa. Añade una tarea, y cambian la lista, el recuento y Deshacer. No hay acciones, reducers ni setters que aprender, y no tienes que suscribirte ni limpiar nada. El marcado es `jods/html`. Para un paquete más pequeño, [`jods/h`](https://jods.run/es/guides/web-components.md#when-to-use-which) escribe la misma página con `h()`. `jods/element` es la clase debajo de los dos. Para compartir la lista con otras personas, añade `sync()` de `jods/live`.

`crypto.randomUUID()` necesita HTTPS o localhost, y un entorno reciente. Si no: `Math.random().toString(36).slice(2)`.

## Instalación

```bash
npm install jods
```

Para probarlo en un proyecto real, sigue el [inicio rápido](https://jods.run/es/tutorials/quickstart.md). Se tarda entre 5 y 10 minutos.

**Navegadores:** Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores. El CSS en `static styles` necesita Firefox 101 o Safari 16.4. **Node:** 18 o posterior. `crypto.randomUUID()` necesita HTTPS o localhost.

## Valores que dependen de otros

`left` es un `computed()` en el store. Lee `todos.left` como cualquier otra clave.

```js
const id = crypto.randomUUID
  ? crypto.randomUUID()
  : Math.random().toString(36).slice(2);
todos.items.push({
  id,
  text: "milk",
  done: false,
});
todos.left; // 1
todos.items[0].done = true;
todos.left; // 0
```

Úsalo en `render()` como cualquier otro valor. Un `computed()` se actualiza solo, y se ejecuta de nuevo únicamente cuando cambia algo que lee.

En TypeScript, ponlo en el store desde el principio, con un tipo de retorno: `left: computed((): number => ...)`. Dale también su tipo a una lista vacía: `items: [] as Todo[]`. Un getter (`get left()`) también funciona, pero se ejecuta de nuevo cada vez que se lee. `computed()` guarda su resultado.

## ¿Ya usas React o Preact?

Usa solo el store. Más adelante puedes pasar los componentes uno a uno, o no hacerlo:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(todos);
  return <p>{left} left</p>;
}
```

El componente se renderiza de nuevo cuando cambia algo que ha leído.

## Haz más con el mismo objeto

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(todos, () => {
  console.log(todos.left);
});

// { items: [...], left: 0 }
json(todos);
```

`persist()` y `history()` ya están en la aplicación de arriba. Cada extra se importa por separado, así que solo envías lo que usas:

| Quieres | Usa |
| --- | --- |
| Crear componentes sin framework | [`jods/html`](https://jods.run/es/guides/web-components.md), luego [`jods/h`](https://jods.run/es/guides/web-components.md#when-to-use-which), luego [`jods/element`](https://jods.run/es/guides/web-components.md) |
| Usar React, Preact, Remix o React Router | [Integraciones con frameworks](https://jods.run/es/guides/framework-integrations.md) |
| Deshacer y rehacer | [`jods/history`](https://jods.run/es/time-travel-debugging.md) |
| Conservar el estado al recargar, en cada pestaña | [`jods/live`](https://jods.run/es/guides/save-and-share.md) |
| Compartirlo entre personas | [`jods/live`](https://jods.run/es/guides/save-and-share.md#with-everybody-else) |
| Mostrar datos según llegan | [`jods/stream`](https://jods.run/es/streaming.md) |
| Traducir tu aplicación | [`jods/i18n`](https://jods.run/es/i18n.md) |

El núcleo no tiene dependencias. Consulta los [tamaños exactos](https://jods.run/es/bundle-size.md).

## Siguiente paso

- [⚡ Inicio rápido: un contador de bellotas](https://jods.run/es/tutorials/quickstart.md) (5-10 minutos)
- [🌀 La idea de jods](https://jods.run/es/dynamics-system.md), en un ejemplo
- [🧩 Organiza tu estado](https://jods.run/es/guides/complex-state-patterns.md) cuando la aplicación crezca
- [⚡ Qué herramienta usar](https://jods.run/es/guides/performance-best-practices.md), en una página
- [🧠 Crea un portal de chat con LLM](https://jods.run/es/tutorials/llm-portal.md) (30 minutos)
