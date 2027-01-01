---
sidebar_position: 1
---

# 🐿️ 🦆 Introducción a jods

**jods es una abstracción de Web Components con un store real.** Tu estado es un objeto normal de JavaScript. Cámbialo y se actualiza cada componente que lo muestra.

Una lista de tareas compartida. Se guarda en el dispositivo, funciona sin conexión, está en vivo para todos, y deshacer solo quita lo que se hizo en esta página.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist, sync } from "jods/live";

const list = store({
  todos: [],
  left: computed(() => list.todos.filter(todo => !todo.done).length),
});
const mine = history(list);
persist(list, "list"); // on this device: after a reload, in other tabs, offline
const server = sync(list, "/live"); // everybody else

class TodoApp extends JodsElement {
  add(event) {
    list.todos.push({ id: crypto.randomUUID(), text: event.target.text.value, done: false });
    event.target.reset();
  }
  render() {
    return html`
      <form @submit=${this.add}>
        <label>New todo <input name="text" autocomplete="off" required /></label>
      </form>
      <ul>
        ${list.todos.map(
          todo => html`<li key=${todo.id}>
            <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
            <input .value=${todo.text} @input=${event => todo.text = event.target.value} />
            <button @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
          </li>`
        )}
      </ul>
      <p>${list.left} left</p>
      <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
      <p>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</p>
    `;
  }
}
TodoApp.define("todo-app"); // <todo-app></todo-app>
```

```html
<todo-app></todo-app>
```

`server.js`, en Node, con `express` y `ws` de npm

```js
import express from "express";
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // before the first page connects

const server = express().use(express.static("public")).listen(3000);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(list, socket));
```

Si la página viene de otro sitio, por ejemplo de Vite: `sync(list, "ws://localhost:3000/live")`.

Eso es una aplicación completa. Añade una tarea y solo cambia la lista. No hay acciones, reducers ni setters que aprender, y no tienes que suscribirte ni limpiar nada. El marcado es `jods/html`. Para un paquete más pequeño, `jods/h` escribe la misma página con `h()`. `jods/element` es la clase debajo de los dos.

## Instalación

```bash
npm install jods
```

Para probarlo en un proyecto real, sigue el [inicio rápido](./tutorials/quickstart). Se tarda entre 5 y 10 minutos.

**Navegadores:** Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores. El CSS en `static styles` necesita Firefox 101 o Safari 16.4. **Node:** 18 o posterior.

## Valores que dependen de otros

`left` es un `computed()` en el store. Lee `list.left` como cualquier otra clave.

```js
list.todos.push({ id: crypto.randomUUID(), text: "milk", done: false });
list.left; // 1
list.todos[0].done = true;
list.left; // 0
```

Úsalo en `render()` como cualquier otro valor. Un `computed()` se actualiza solo, y se ejecuta de nuevo únicamente cuando cambia algo que lee.

En TypeScript, ponlo en el store desde el principio, con un tipo de retorno: `left: computed((): number => ...)`. Dale también su tipo a una lista vacía: `todos: [] as Todo[]`. Un getter (`get left()`) también funciona, pero se ejecuta de nuevo cada vez que se lee. `computed()` guarda su resultado.

## ¿Ya usas React o Preact?

Usa solo el store. Más adelante puedes pasar los componentes uno a uno, o no hacerlo:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(list);
  return <p>{left} left</p>;
}
```

El componente se renderiza de nuevo cuando cambia algo que ha leído.

## Haz más con el mismo objeto

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(list, () => {
  console.log(list.left);
});

// { todos: [...], left: 0 }
json(list);
```

`persist()`, `sync()` y `history()` ya están en la aplicación de arriba. Cada extra se importa por separado, así que solo envías lo que usas:

| Quieres | Usa |
| --- | --- |
| Crear componentes sin framework | [`jods/html`](./guides/web-components), luego [`jods/h`](./guides/web-components#when-to-use-which), luego [`jods/element`](./guides/web-components) |
| Usar React, Preact, Remix o React Router | [Integraciones con frameworks](./guides/framework-integrations) |
| Deshacer y rehacer | [`jods/history`](./time-travel-debugging) |
| Conservar el estado al recargar, en cada pestaña | [`jods/live`](./guides/save-and-share) |
| Compartirlo entre personas | [`jods/live`](./guides/save-and-share#with-everybody-else) |
| Mostrar datos según llegan | [`jods/stream`](./streaming) |
| Traducir tu aplicación | [`jods/i18n`](./i18n) |

El núcleo no tiene dependencias. Consulta los [tamaños exactos](./bundle-size).

## Siguiente paso

- [⚡ Inicio rápido: un contador de bellotas](./tutorials/quickstart) (5-10 minutos)
- [🌀 La idea de jods](./dynamics-system), en un ejemplo
- [🧩 Organiza tu estado](./guides/complex-state-patterns) cuando la aplicación crezca
- [⚡ Qué herramienta usar](./guides/performance-best-practices), en una página
- [🧠 Crea un portal de chat con LLM](./tutorials/llm-portal) (30 minutos)
