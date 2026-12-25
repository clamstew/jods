---
title: Web Components
description: Crea componentes con un store de jods y sin framework
---

# Crea Web Components

Un componente es una clase con un método `render()`. Lee un store dentro, y el componente se actualiza cuando ese valor cambia.

```js
// my-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>+</button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
```

Úsalo como cualquier etiqueta HTML, en una página normal o dentro de React, Vue o Svelte:

```html
<my-counter></my-counter>
```

No te suscribes ni limpias nada. Varios cambios en un evento dan un solo render, y solo se tocan las partes de la página que cambian, así que el foco y el texto escrito se conservan.

## Estado para un componente o para muchos {#state-for-one-component-or-for-many}

Un store fuera de la clase, como arriba, lo comparten todos los `<my-counter>`. Para un estado propio de cada elemento, haz del store un campo. `render()` recibe el elemento, así que tómalo de ahí:

```js
class MyCounter extends JodsElement {
  state = store({ count: 0 });
  render({ state }) {
    return html`<button @click=${() => state.count++}>${state.count}</button>`;
  }
}
```

## Escribe el HTML

Dentro de `` html`...` ``:

| Escribes | Hace |
| --- | --- |
| `${value}` | Muestra texto, un nodo, otra plantilla o una lista. `null`, `false` y `""` no muestran nada, pero `0` sí se muestra. |
| `@click=${fn}` | Escucha un evento |
| `.value=${text}` | Asigna una propiedad. Úsalo para inputs, objetos y listas. |
| `class="card ${size}"` | Asigna un atributo |
| `?disabled=${busy}` | Añade o quita un atributo |
| `key=${id}` | En una fila: conserva sus elementos cuando la lista cambia de orden |

Para mostrar solo una lista, ponla en una plantilla: devuelve `` html`${rows}` ``.

**Para mostrar algo solo si existe,** usa `&&`. Con un número, compara: `count > 0 && …`, o la página muestra `0`.

```js
// Antes
html`${user.note ? html`<p>${user.note}</p>` : ""}`;
// Después
html`${user.note && html`<p>${user.note}</p>`}`;
```

**Una parte sin estado propio puede ser una función.** Se renderiza junto con el componente que la llama, así que haz un elemento cuando tenga estado propio o sea una fila de una [lista grande y activa](./performance-best-practices.md#rows).

```js
// Antes
class PriceTag extends JodsElement {
  static props = { price: 0 };
  render({ price }) { return html`<b>${price} €</b>`; }
}
PriceTag.define("price-tag");
html`<price-tag .price=${item.price}></price-tag>`;

// Después
const priceTag = price => html`<b>${price} €</b>`;
html`${priceTag(item.price)}`;
```

El texto siempre se muestra como texto, así que lo que escribe un usuario no puede añadir HTML.

Para mostrar HTML en el que confías, como tu propio Markdown ya convertido, usa la propiedad: `` html`<div .innerHTML=${article.html}></div>` ``. El texto de otras personas tiene que pasar antes por un limpiador como [DOMPurify](https://github.com/cure53/DOMPurify).

## Pasa datos {#props}

Escribe las entradas y sus valores por defecto en `static props`:

```js
class UserCard extends JodsElement {
  static props = { user: null, size: 40, compact: false };
  render({ user, size }) {
    return html`<img width=${size} src=${user.photo} /> ${user.name}`;
  }
}
UserCard.define("user-card");

// en otro componente
html`<user-card .user=${team.lead} size="64"></user-card>`;
```

El elemento se pasa a `render()`, así que puedes tomar las props que necesitas. Extrae valores, no métodos: llama a un método con `this.save()`.

En TypeScript, nombra las props otra vez después de `extends` (desde la 4.6). Así se comprueban `this.size`, `render()` y `card.size = 64` desde otro código:

```ts
class UserCard extends JodsElement<typeof UserCard.props> {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: UserCard) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

Los objetos, listas y funciones se pasan con un punto: `.user=${...}`. Los textos, números e interruptores también pueden ser atributos normales. Una lista que viene de un store se cambia directamente: `this.items.push(x)`. Si asignas una nueva, `this.items = [...]`, el store no la recibe.

### ¿Las props pasan al estado? {#props-or-state}

Normalmente no. Pasa el propio objeto del store y cámbialo ahí mismo. Todo lo que lo muestra se actualiza:

```js
class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <button @click=${() => todo.done = !todo.done}>
        ${todo.done ? "✅" : "⬜"} ${todo.text}
      </button>
    `;
  }
}
TodoRow.define("todo-row");
```

```js
html`<todo-row .todo=${list.todos[0]}></todo-row>`;
```

Los valores simples, como `size` o una etiqueta, también son props. El padre los cambia y el elemento se renderiza de nuevo.

**Un formulario con un botón Guardar tampoco necesita una copia.** El campo conserva lo que alguien escribe hasta que guarda:

```js
class TodoEdit extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    const save = event => {
      todo.text = event.target.elements.text.value;
      event.target.reset();
    };
    return html`
      <form @submit=${save}>
        <input name="text" value=${todo.text} />
        <button>Save</button>
      </form>
    `;
  }
}
TodoEdit.define("todo-edit");
```

`value=` es solo el valor inicial, así que un render no reemplaza el texto escrito. El `reset()` después de guardar importa: sin él, un campo en el que alguien ha escrito ya no muestra los cambios posteriores del store.

Pon un `key` al elemento para que el texto escrito se quede con su tarea:

```js
html`${list.todos.map(todo => html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`)}`;
```

Haz lo mismo cuando un mismo sitio muestra primero una tarea y luego otra. Ahí, un `key` solo funciona en su propio `` html`…` `` dentro de `${…}`:

```js
html`<main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>`;
```

Si escribes `<todo-edit>` directamente en `<main>`, el `key` no hace nada, y el texto escrito para la primera se guarda en la segunda.

### Avisa a la página de que pasó algo {#events}

Muchas veces basta con cambiar el store, y todos lo ven. Para un elemento que otros usan sin tu store, envía un evento:

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
ColorPick.define("color-pick");

// en otro componente
html`<color-pick @pick=${e => theme.color = e.detail}></color-pick>`;
```

Fuera de jods también se oye con `element.addEventListener("pick", …)`. Si el elemento está dentro de un shadow root, añade `composed: true` para que el evento salga de él.

## Listas e inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

function add() {
  todos.items.push({ id: Date.now(), text: todos.draft, done: false });
  todos.draft = "";
}

class TodoList extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <input .value=${todos.draft} @input=${event => todos.draft = event.target.value} />
      </form>
      <ul>
        ${todos.items.map(
          item => html`<li key=${item.id}>
            <input type="checkbox" .checked=${item.done} @change=${() => item.done = !item.done} />
            ${item.text}
          </li>`
        )}
      </ul>
    `;
  }
}
TodoList.define("todo-list");
```

`push()` e `item.done = ...` actualizan la página. Con `key`, una fila conserva su foco y su texto cuando se añaden o mueven otras.

La página no se recarga: `@submit` en un formulario sin `action` ni `method` llama a `preventDefault()` por ti. Un botón que no deba enviar el formulario necesita `type="button"`.

**Varios campos que escriben en el store mientras alguien teclea** necesitan un solo manejador, en un elemento que los rodea:

```js
// Antes
html`<div>
  <input .value=${user.first} @input=${e => user.first = e.target.value} />
  <input .value=${user.last} @input=${e => user.last = e.target.value} />
</div>`;

// Después
html`<div @input=${e => user[e.target.name] = e.target.value}>
  <input name="first" .value=${user.first} />
  <input name="last" .value=${user.last} />
</div>`;
```

Cada campo dentro de él necesita entonces un `name`. Los números llegan como texto. TypeScript pide `(user as any)[e.target.name]`. Para un checkbox, toma `e.target.type === "checkbox" ? e.target.checked : e.target.value`, también si el checkbox tiene su propio manejador.

**Un componente también es un elemento HTML,** y todo elemento ya tiene métodos como `remove()`, `append()` y `closest()`. Llama al tuyo `removeItem()`, no `remove()`.

### Campos que solo lees al enviar {#form-fields}

`.value=` pone el valor del campo en cada render. Si el store no lo sigue con `@input` o `@change`, el siguiente render vuelve a poner el valor anterior, y un `<select>` salta a su opción anterior.

En un formulario con un botón Guardar, pon solo el valor inicial, con `value=` y `?selected=`, y lee los campos al enviar. Así el formulario también puede mostrar otras cosas que cambian:

```js
function save(event) {
  // Antes: settings.name = event.target.elements.name.value, etc.
  Object.assign(settings, Object.fromEntries(new FormData(event.target)));
  event.target.reset();
}

class SettingsForm extends JodsElement {
  render() {
    return html`
      <form @submit=${save}>
        <input name="name" value=${settings.name} />
        <select name="size">
          ${["small", "large"].map(
            size => html`<option ?selected=${size === settings.size}>${size}</option>`
          )}
        </select>
        <button>Save</button>
      </form>
    `;
  }
}
SettingsForm.define("settings-form");
```

`FormData` contiene los campos que tienen un `name`, todos como texto, así que convierte tú los números. Un checkbox sin marcar falta en él: escribe `settings.news = event.target.elements.news.checked`.

Un `<textarea>` no tiene atributo `value`. Pon su valor inicial con `.defaultValue=`.

Con `reset()` después de guardar, los campos vuelven a seguir al store. Restablece todos los campos del formulario, así que guárdalos todos antes. El texto de un campo que no guardaste se pierde.

Los navegadores ignoran `autofocus` cuando algo en la página ya tiene el foco. Para poner el foco en un campo que acaba de aparecer, consulta [Haz algo después de un render](#after-render).

## Inicia y detén otras cosas

Usa `onconnect()` para temporizadores, eventos de la página y peticiones. Pasa `this.signal` y se detienen al quitar el elemento:

```js
const clock = store({ now: "" });
const tick = () => clock.now = new Date().toLocaleTimeString();

class LiveClock extends JodsElement {
  onconnect() {
    tick();
    const timer = setInterval(tick, 1000);
    this.signal.addEventListener("abort", () => clearInterval(timer));
    window.addEventListener("focus", tick, { signal: this.signal });
  }
  render() {
    return html`<time>${clock.now}</time>`;
  }
}
```

Lo que no acepta una señal, límpialo cuando esta termine, como el temporizador de aquí. `ondisconnect()` también sirve.

**Los atajos de teclado** no deben ejecutarse mientras alguien escribe. `event.target` no basta para eso: con un campo dentro de un shadow root, es el elemento que lo contiene. En TypeScript, escribe `(event.composedPath()[0] as Element)`.

```js
// Antes: no ve los campos dentro de un shadow root
if (event.target.closest("input, textarea")) return;
// Después
if (event.composedPath()[0].closest("input, textarea, select, [contenteditable]")) return;
```

## Haz algo después de un render {#after-render}

Desde la 4.6, `onrender()` se ejecuta después de cada render. Úsalo cuando necesites los elementos reales, por ejemplo para abrir un `<dialog>`. Cualquier código puede abrir este con `state.open = true`:

```js
const state = store({ open: false });

class HelpDialog extends JodsElement {
  render() {
    return html`
      <dialog @cancel=${() => state.open = false}>
        <button @click=${() => state.open = false}>Cerrar</button>
      </dialog>
    `;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (state.open && !dialog.open) dialog.showModal();
    if (!state.open) dialog.close();
  }
}
```

Un valor del store que lees en él vuelve a renderizar el elemento, como en `render()`. Se ejecuta a menudo, así que comprueba primero si hay algo que hacer.

No lo hagas `async`. Los valores del store leídos después de un `await` no se siguen, los errores no se registran, y una escritura en el store después de un `await` en cada llamada puede bloquear la página.

Para enfocar un campo una vez, tras un clic, no lo necesitas. Espera el render en el manejador:

```js
html`<button @click=${async () => {
  state.editing = true;
  await null;
  this.querySelector("input").focus();
}}>Editar</button>`;
```

Funciona cuando el campo está en el mismo componente. Si está en un componente hijo, usa `onrender()` allí.

## Estilos {#styling}

Los componentes usan el CSS normal de la página, así que tus hojas de estilo, temas y Tailwind funcionan. Para que una regla quede dentro de un componente, usa `@scope`:

```css
@scope (todo-list) {
  li { display: flex; gap: 0.5rem; }
}
```

Para un widget que va en páginas de otros, usa Shadow DOM. Los estilos de la página no entran y los tuyos no salen:

```js
import widgetStyles from "./my-widget.css?inline"; // Vite

class MyWidget extends JodsElement {
  static shadow = true;
  static styles = widgetStyles;

  render() {
    return html`<p>Page styles do not reach me.</p>`;
  }
}
```

Tu reset tampoco entra, así que repítelo en estos estilos: `*, ::before, ::after { box-sizing: border-box; }`.

## Prueba un componente {#testing}

Las pruebas pueden ejecutarse en Node, sin navegador. Sirven `linkedom` y `jsdom`. Define tres globales antes de importar el componente:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.querySelector("b").textContent, "1");
});
```

Usa un navegador real para el foco, el diseño y las animaciones. `linkedom` no los tiene. Tampoco puede asignar `.value` a un `<select>`; `jsdom` sí.

## Cuándo usar cuál {#when-to-use-which}

Empieza con `jods/html`. Los demás son para cuando el tamaño importa más.

| Opción | Tamaño total (gzip), con tu store | Úsalo cuando |
| --- | ---: | --- |
| `jods/html` | **9,16 kB** | Quieres HTML normal. La mejor opción para la mayoría de aplicaciones. |
| `jods/h` | **6,50 kB** | Quieres el paquete más pequeño. Escribes `h("b", null, text)`. Crea elementos nuevos en cada render, así que deja los inputs, botones y enlaces en `build()`, o pierden el foco. |
| `jods/element` | **6,26 kB** | Cambias la página tú mismo. |
| `jods/list` | **+393 B** | Adicional. Filas con clave para `jods/h` o para listas que construyes tú. |

**¿Por qué algunos componentes tienen `build()`?** `jods/html` actualiza los elementos en su sitio, así que basta con `render()`. Con los otros dos, conservas tú los elementos: `build(root)` se ejecuta una vez y los crea, y `render()` se ejecuta con cada cambio y los actualiza.

¿Ya usas Lit? Sigue con él: llama a `this.requestUpdate()` desde `store.subscribe()`. Mira [Lit](./web-components-reference#lit).

## Comparado con escribirlo a mano {#by-hand}

Puedes crear custom elements solo con lo que trae el navegador. Este es un mismo `<user-card>`, de las dos maneras:

```js
// A mano
class UserCard extends HTMLElement {
  static observedAttributes = ["size"];
  #user = null;
  get user() { return this.#user; }
  set user(user) { this.#user = user; this.render(); }
  get size() { return Number(this.getAttribute("size")) || 40; }
  set size(size) { this.setAttribute("size", size); }
  attributeChangedCallback() { this.render(); }
  connectedCallback() {
    this.innerHTML = `<img alt=""> <b></b>`;
    for (const name of ["user", "size"]) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name]; // asignado antes de define()
      delete this[name];
      this[name] = value;
    }
    this.render();
  }
  render() {
    if (!this.firstChild) return;
    this.querySelector("img").width = this.size;
    this.querySelector("img").src = this.user?.photo ?? "";
    this.querySelector("b").textContent = this.user?.name;
  }
}
customElements.define("user-card", UserCard);
```

```js
// Con jods
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class UserCard extends JodsElement {
  static props = { user: null, size: 40 };
  render({ user, size }) {
    return html`
      <img alt="" width=${size} src=${user?.photo}> <b>${user?.name}</b>
    `;
  }
}
UserCard.define("user-card");
```

Escribimos tres componentes de las dos maneras (un contador, una lista de tareas y una tarjeta de usuario) y ejecutamos las mismas pruebas en cada uno:

| | A mano | jods |
| --- | ---: | ---: |
| Líneas de código | 227 a 252 | **93 a 109** |
| Tamaño (gzip), los tres | **1,8 kB** | 10,7 kB |
| Cambiar una de 1000 filas | **0,7 ms** | de 3 a 6 ms |
| Lo mismo, si cada fila es un elemento propio | - | **0,6 ms** |

Las líneas dependen de cómo se cuenten: a mano, con o sin una pequeña clase base propia; con jods, con o sin que Prettier divida las plantillas.

**Lo que ganas es menos código y menos errores.** jods se encarga de esto: el texto del usuario no puede convertirse en HTML, una propiedad asignada antes de que exista el elemento sigue funcionando, varios cambios dan un solo render y las suscripciones al store terminan cuando se quita el elemento.

**A mano es más pequeño y más rápido.** Para un único widget pequeño en la página de otra persona, es la mejor opción. También permite reflejar propiedades en atributos, algo que jods no hace.

## ¿No se ve nada? {#nothing-shows}

1. ¿Se importa el archivo? `import "./user-card.js"` tiene que ejecutarse en la página.
2. ¿Está `UserCard.define("user-card")` después de la clase? El nombre necesita un guion, y tiene que ser el mismo que en tu HTML.
3. ¿Devuelve `render()` la plantilla? Un `return` seguido de un salto de línea no devuelve nada.
4. ¿Hay un error en la consola, por ejemplo porque un dato todavía es `null`? Escribe `user?.name`, o muestra otra cosa hasta que llegue.

## Más

- [Referencia de Web Components](./web-components-reference): todas las reglas, HTML del servidor, elementos de formulario y casos límite
- [Organiza tu estado](./complex-state-patterns) cuando la aplicación crezca
- [Qué herramienta usar](./performance-best-practices), en una página
