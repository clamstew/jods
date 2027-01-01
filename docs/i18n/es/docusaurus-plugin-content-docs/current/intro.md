---
sidebar_position: 1
---

# 🐿️ 🦆 Introducción a jods

**jods es una abstracción de Web Components con un store real.** Tu estado es un objeto normal de JavaScript. Cámbialo y se actualiza cada componente que lo muestra.

Una lista de tareas. Se guarda en el dispositivo, y deshacer solo quita lo que se hizo en esta página.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { history } from "jods/history";
import { persist } from "jods/live";

const todos = store({
  items: [],
  left: computed(() => todos.items.filter(todo => !todo.done).length),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own store, so it is not saved and makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text, done: false });
  form.text = "";
}

class TodoApp extends JodsElement {
  field = h("input", { oninput: event => form.text = event.target.value, onkeydown: event => event.key === "Enter" && add() });
  list = h("ul");
  left = h("p");
  undo = h("button", { type: "button", onclick: () => todosHistory.undo() }, "Undo");
  redo = h("button", { type: "button", onclick: () => todosHistory.redo() }, "Redo");
  build(root) {
    root.append(this.field, h("button", { type: "button", onclick: add }, "Add"), this.list, this.left, this.undo, this.redo);
  }
  render() {
    this.field.value = form.text;
    reconcileList(this.list, todos.items, todo => todo.id, (todo, _i, li = h("li")) => {
      li.replaceChildren(
        h("label", null, h("input", { type: "checkbox", ".checked": todo.done, onchange: () => todo.done = !todo.done }), " ", todo.text),
        h("button", { type: "button", onclick: () => todos.items = todos.items.filter(item => item.id !== todo.id) }, "Remove"),
      );
      return li;
    });
    this.left.textContent = todos.left + " left";
    this.undo.disabled = !todosHistory.canUndo;
    this.redo.disabled = !todosHistory.canRedo;
  }
}
TodoApp.define("todo-app");
```

```html
<todo-app></todo-app>
```

Eso es una aplicación completa. Añade una tarea y solo cambia la lista. No hay acciones, reducers ni setters que aprender, y no tienes que suscribirte ni limpiar nada. El marcado es `jods/h`. `jods/html` escribe la misma página con plantillas. `jods/element` es la clase debajo de los dos. Para compartir la lista con otras personas, añade `sync()` de `jods/live`.

`crypto.randomUUID()` necesita HTTPS o localhost, y un entorno reciente. Si no: `Math.random().toString(36).slice(2)`.

## Instalación

```bash
npm install jods
```

Para probarlo en un proyecto real, sigue el [inicio rápido](./tutorials/quickstart). Se tarda entre 5 y 10 minutos.

**Navegadores:** Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores. El CSS en `static styles` necesita Firefox 101 o Safari 16.4. **Node:** 18 o posterior. `crypto.randomUUID()` necesita HTTPS o localhost.

## Valores que dependen de otros

`left` es un `computed()` en el store. Lee `todos.left` como cualquier otra clave.

```js
todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text: "milk", done: false });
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
