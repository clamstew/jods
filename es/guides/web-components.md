# Web Components

> Crea componentes con un store de jods y sin framework

# Crea Web Components

Un componente es una clase con un método `render()`, o [solo una función](#without-a-class). Lee un store dentro, y el componente se actualiza cuando ese valor cambia.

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

## Sin clase {#without-a-class}

Un componente que solo muestra algo puede ser una función. Este es el mismo contador:

```js
import { store } from "jods";
import { define } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

define("my-counter", () => html`
  <button @click=${() => counter.count++}>+</button>
  <b>${counter.count}</b>
`);
```

Con props, sus primeros valores van antes de la función. Funcionan como [`static props`](#props) en una clase:

```js
define("user-card", { user: null, size: 40 }, ({ user, size }) => html`
  <img width=${size} src=${user.photo} /> ${user.name}
`);
```

La función es el `render()` del componente: recibe el elemento, y se ejecuta de nuevo cuando algo que leyó ha cambiado. Crea el store al lado, no dentro. Todos los elementos con este nombre comparten ese store.

Escribe una clase cuando cada elemento necesita su propio estado, o para `onconnect()`, un método o un shadow root.

## Estado para un componente o para muchos {#state-for-one-component-or-for-many}

Un store fuera de la clase, como arriba, lo comparten todos los `<my-counter>`. Para un estado propio de cada elemento, haz del store un campo de la clase. Deja el componente en su propio archivo, importa lo que uses y llama a `define()` justo después de la clase:

```js
// own-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class OwnCounter extends JodsElement {
  state = store({ count: 0 });
  render({ state }) {
    return html`<button @click=${() => state.count++}>${state.count}</button>`;
  }
}
OwnCounter.define("own-counter");
```

`render()` recibe el elemento, así que puedes tomar `state` de ahí como arriba, o escribir `this.state.count`. Dos copias en una página tienen cada una su propio store.

### Los campos normales de clase no son reactivos {#own-fields-not-reactive}

Un campo como `open = false` es JavaScript normal. Escribir `this.open = !this.open` cambia el valor y la página sigue igual. Pon el valor en un store con `state = store({ open: false })`, y usa `this.state.open` o `render({ state })`. O llama a `this.update()` después de esa asignación si quieres un re-render manual. Eso cubre solo esa asignación.

Para contabilidad que no debe volver a renderizar, nombra el campo con `_` al inicio o hazlo privado con `#`: temporizadores, nodos DOM en caché y contadores solo para pruebas. Ejemplos: `_timer`, `#dialog`, `_renders`.

`jods/element` avisa de esto solo en builds de desarrollo. El aviso aparece solo si `render()` leyó un campo de clase propio de un `JodsElement`, después asignaste un valor a ese campo y no hubo un nuevo render. Aparece una vez por clase y campo. Los cambios in situ no generan aviso. Por ejemplo, `this.items.push(x)` y `this.draft.text = "hi"`. El build de producción elimina el aviso, así que ahí añade 0 B. Para una clase `XToggle` con `open = false` en la etiqueta `x-toggle`, la consola muestra:

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

Ver [Avisos en desarrollo](https://jods.run/es/api-reference.md#development-hints).

Dos copias de un widget en una página necesitan su propio store. Para un widget con componentes hijos, deja el store en el padre. `this.closest("x-tabs")` no atraviesa un shadow root. Usa `ancestor()` de `jods/element` para encontrar el padre a través del Shadow DOM. Prefiere la clase del padre (`ancestor(this, XTabs)`), no una etiqueta en string. `ancestor()` lanza un error cuando no hay un padre que coincida. Pasa `{ optional: true }` para obtener `null` en su lugar. En la 6.0, `ancestor()` recorre los nodos `<slot>` asignados (`n.assignedSlot || n.parentNode || n.host`), así que un hijo en un slot encuentra un envoltorio alrededor de `<slot>` dentro de un shadow root abierto. Para la tabla completa de decisión (props, stores de módulo, Lit), ver [¿Dónde debe vivir el estado?](https://jods.run/es/where-state-lives.md).

```js
// x-tabs.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

export class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
```

```js
// x-tab.ts
import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";
import { XTabs } from "./x-tabs";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const { tabs } = ancestor(this, XTabs);
    return html`<button ?data-active=${tabs.active === name} @click=${() => { tabs.active = name; }}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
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

Para mostrar solo una lista, ponla en una plantilla: devuelve `` html`${rows}` ``. Para mostrar algo solo si existe, escribe `` ${user.note && html`<p>${user.note}</p>`} ``. Con un número, compara: `count > 0 && …`, o la página muestra `0`.

**Una parte sin estado propio puede ser una función.** Se renderiza junto con el componente que la llama. Haz un elemento cuando tenga estado propio o sea una fila de una [lista grande y activa](https://jods.run/es/guides/performance-best-practices.md#rows).

```js
const priceTag = price => html`<b>${price} €</b>`;
html`<p>Total: ${priceTag(cart.total)}</p>`;
```

El texto siempre se muestra como texto, así que lo que escribe un usuario no puede añadir HTML. Para mostrar HTML en el que confías, como tu propio Markdown ya convertido, usa la propiedad: `` html`<div .innerHTML=${article.html}></div>` ``. El texto de otras personas tiene que pasar antes por un limpiador como [DOMPurify](https://github.com/cure53/DOMPurify).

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

`value=` es solo el valor inicial, así que un render no reemplaza el texto escrito. El `reset()` después de guardar importa si antes cambias el texto, por ejemplo con `trim()`: sin él, el campo ya no muestra los cambios posteriores del store. Antes de la 5.0, importa siempre.

Pon un `key` al elemento para que el texto escrito se quede con su tarea. Hazlo en una lista y también cuando un mismo sitio muestra primero una tarea y luego otra:

```js
html`${list.todos.map(todo => html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`)}`;
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Sin el `key`, el texto escrito para la primera se guarda en la segunda. Antes de la 5.0, un `key` dentro de otro HTML no hace nada: escribe allí `` <main>${html`<todo-edit key=…></todo-edit>`}</main> ``.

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

**Un componente también es un elemento HTML,** y todo elemento ya tiene métodos como `remove()`, `append()` y `closest()`. Llama al tuyo `removeItem()`, no `remove()`.

### Campos que solo lees al enviar {#form-fields}

`.value=` pone el valor del campo en cada render. Mientras el campo tiene el foco, el texto que da el mismo número (`1.`, `1.0`) se queda, y también una entrada sin terminar como `-` cuando el store tiene NaN. Un número distinto, o cualquier valor que no es un número, se escribe como siempre. Hay algunas excepciones mientras el campo tiene el foco. Un campo numérico que muestra `-` puede conservarlo cuando otra parte de la aplicación pone el store a 0. Un campo de texto conserva el texto escrito que no es un número, como `abc`, mientras el store es `NaN`. Un campo de texto que solo contiene espacios los conserva mientras el store es `0`. Quitar el foco del campo no escribe nada. El siguiente render, cuando el campo ya no tiene el foco, muestra el valor del store. Si el store no lo sigue con `@input` o `@change`, el siguiente render vuelve a poner el valor anterior, y un `<select>` salta a su opción anterior. En un `<select multiple>`, cada opción tiene el suyo: `<option .selected=${s.tags.includes(tag)}>`, y `@change` toma `Array.from(event.target.selectedOptions, (o) => o.value)`.

**Una escritura que no cambia nada no renderiza nada.** Con `s.count = Math.min(10, event.target.valueAsNumber)` y ya un 10 en el store, el campo se queda con el 500 que alguien escribió. Escribe después `event.target.value = s.count`.

En un formulario con un botón Guardar, pon solo el valor inicial, con `value=` y `?selected=`, y lee los campos al enviar. Así el formulario también puede mostrar otras cosas que cambian:

```js
function save(event) {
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

`FormData` toma cada campo que tiene un `name`, como texto, así que convierte tú los números. Un checkbox sin marcar falta: añade `settings.news = event.target.elements.news.checked`. `value=` también funciona en un `<textarea>`. Antes de la 5.0, usa ahí `.defaultValue=`.

Con `reset()` después de guardar, los campos vuelven a seguir al store. También borra el texto de los campos que no guardaste.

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
LiveClock.define("live-clock");
```

Lo que no acepta una señal, límpialo cuando esta termine, como el temporizador de aquí. `ondisconnect()` también sirve.

**Los atajos de teclado** no deben ejecutarse mientras alguien escribe. Empieza el manejador con `if (event.composedPath()[0].closest("input, textarea, select, [contenteditable]")) return;` Con `event.target` no ves un campo dentro de un shadow root: es entonces el elemento que lo contiene.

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
HelpDialog.define("help-dialog");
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

Para un widget que va en páginas de otros, usa Shadow DOM. Los estilos de la página no entran y los tuyos no salen. Tu reset tampoco entra, así que repítelo en estos estilos: `*, ::before, ::after { box-sizing: border-box; }`.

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

## Prueba un componente {#testing}

Las pruebas pueden ejecutarse en Node, sin navegador. Sirven `linkedom` y `jsdom`. Define las globales antes de importar el componente.

Con `linkedom`, define tres globales:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { flush } from "jods";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  flush(); // draws what the click has changed
  assert.equal(el.querySelector("b").textContent, "1");
});
```

Con `jsdom`, define también `AbortController` y `AbortSignal` de la misma ventana. Si no, `window.addEventListener(..., { signal: this.signal })` en `onconnect()` lanza un `TypeError`, porque el `AbortSignal` de Node es de otro realm:

```js
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
  AbortController: window.AbortController,
  AbortSignal: window.AbortSignal,
});
```

Para ver los avisos de desarrollo de jods en pruebas de Node, ejecuta `node -C development --test`. Un `node --test` normal carga las exportaciones de producción aunque `NODE_ENV=development`.

Usa un navegador real para el foco, el diseño y las animaciones. `linkedom` no los tiene. `linkedom` también lanza un `TypeError` con `<select .value=...>` y aborta el render del componente, así que las pruebas de `<select>` controlados necesitan `jsdom` o un navegador real.

## Cuándo usar cuál {#when-to-use-which}

Empieza con `jods/html`. Los demás son para cuando el tamaño importa más.

| Opción | Tamaño total (gzip), con tu store | Úsalo cuando |
| --- | ---: | --- |
| `jods/html` | **7,35 kB** | Quieres HTML normal. La mejor opción para la mayoría de aplicaciones. |
| `jods/h` | **4,00 kB** | Quieres el paquete más pequeño. Escribes `h("b", null, text)`. Crea elementos nuevos en cada render, así que deja los inputs, botones y enlaces en `build()`, o pierden el foco. |
| `jods/element` | **3,73 kB** | Cambias la página tú mismo. |
| `jods/list` | **+711 B** | Adicional. Filas con clave para `jods/h` o para listas que construyes tú. |

**¿Por qué algunos componentes tienen `build()`?** `jods/html` actualiza los elementos en su sitio, así que basta con `render()`. Con los otros dos, conservas tú los elementos: `build(root)` se ejecuta una vez y los crea, y `render()` se ejecuta con cada cambio y los actualiza.

¿Ya usas Lit? Sigue con él: llama a `this.requestUpdate()` en `onUpdate()`. Mira [Lit](https://jods.run/es/guides/web-components-reference.md#lit).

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
| Tamaño (gzip), los tres | **1,8 kB** | 7,73 kB |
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

## Comparado con otras librerías {#compared-with-other-libraries}

Estas librerías se apoyan en primitivas del navegador: Custom Elements, Shadow DOM, eventos del DOM, plantillas y slots, y callbacks de ciclo de vida. Añaden estado reactivo y renderizado declarativo. jods hace lo mismo. jods se centra en un store compartido de objeto normal. Vive fuera del elemento, y React y Preact también pueden leerlo y escribirlo.

Las propiedades reactivas de Lit pertenecen a cada elemento. `@lit/context` puede pasar datos hacia abajo en un árbol. Con jods, varios elementos, más React o Preact, comparten un `store()` como una app de React comparte estado.

jods también usa sintaxis de objeto normal. Escribes `state.count++` y `state.user.name = "x"`. Las librerías de signals suelen envolver el valor: Preact signals usa `.value`, `@lit-labs/signals` usa `.get()` y `.set()`, y Solid signals usa llamadas a función. Como los signals, jods rastrea lo que lee cada `render()`, sin esa sintaxis envolvente. Solo se vuelven a renderizar los elementos que leyeron una clave que cambió. Después, `jods/html` actualiza solo las partes que cambiaron.

Los tamaños de abajo son minificados + gzip de [Comparación](https://jods.run/es/comparison.md#web-components). Prefiere `jods/html` primero, luego `jods/h`, y después `jods/element` solo. Cada tamaño de jods incluye un `store()` completo. Los demás tamaños de la tabla no incluyen un store compartido. Eso deja fuera el `store` de Hybrids y `@stencil/store`. Para más sobre las ventajas y límites, mira [Por qué jods para Web Components](https://jods.run/es/guides/why-jods-web-components.md).

| Librería | Modelo de programación | Renderizado | Store compartido | Sintaxis de estado | Tamaño |
| --- | --- | --- | --- | --- | --- |
| jods | clase + `render()` | sin VDOM con `jods/html` | `store()` de primera clase | objeto normal | 7,35 kB con `jods/html` |
| [Lit](https://lit.dev) | clase + `render()` | sin VDOM | trae el tuyo, o `@lit/context` | props del elemento | 5,75 kB |
| [FAST Element](https://www.fast.design) | clase + plantilla | sin VDOM | observables | campos del elemento | 14,98 kB |
| [Hybrids](https://hybrids.js.org) | objeto normal + `define` | sin VDOM | `store` incluido | descriptores | 10,10 kB |
| [Atomico](https://atomico.gitbook.io) | función + hooks | VDOM | props / hooks | `useProp` | 4,21 kB |
| [Stencil](https://stenciljs.com) | clase + JSX | VDOM en runtime | `@stencil/store` opcional | `@State` | 4,20 kB |
| [Lume Element](https://github.com/lume/element) | clase + plantilla | sin VDOM | signals | campos `@signal` | 17,88 kB |
| [Web Component Base](https://webcomponent.io) | clase + `template` | VDOM con `html` | trae el tuyo | `this.props` | sin cifra |

`store` + `jods/element` es 3,73 kB sin plantillas. Lit 3.3.3 es 5,75 kB con `LitElement` + `html`, sin store compartido en esa cifra. Hybrids con su `store` es 16,36 kB. El tamaño de Lume incluye `solid-js/html`. El de Stencil es un contador compilado sin `@stencil/store`.

Lit y FAST van por delante en tamaño del ecosistema, madurez, herramientas de SSR y catálogos de componentes. Stencil ofrece un flujo centrado en el compilador. Puede generar wrappers para React, Vue y Angular. jods es más joven. Se centra en un store compartido de objeto normal, sin paso de build.

```js
// jods: objeto normal compartido
state.count++;
state.user.name = "Ada";

// Preact signals
count.value++;

// @lit-labs/signals
count.set(count.get() + 1);

// Solid signals, que Lume también usa
setCount(count() + 1);
```

### Frameworks que generan custom elements {#frameworks-that-output-custom-elements}

Svelte, Vue, Solid y Angular pueden compilar o envolver componentes como custom elements. Son frameworks completos primero. React consume custom elements, y mantiene su propio modelo de componentes.

| Framework | Camino a custom element |
| --- | --- |
| [Svelte](https://svelte.dev/docs/svelte/custom-elements) | `customElement` en `<svelte:options>` |
| [Vue](https://vuejs.org/guide/extras/web-components#building-custom-elements-with-vue) | `defineCustomElement` |
| [Solid](https://www.npmjs.com/package/solid-element) | `solid-element` |
| [Angular](https://angular.dev/guide/elements) | `@angular/elements` |
| [React](https://react.dev/blog/2024/12/05/react-19#support-for-custom-elements) | React 19+ consume custom elements; no genera custom elements de serie |

El mismo `store()` de jods también funciona desde React y Preact con `useJods()`, así que puedes mover un componente cada vez.

## Más

- [Por qué jods para Web Components](https://jods.run/es/guides/why-jods-web-components.md)
- [Comparación de librerías de Web Components](https://jods.run/es/comparison.md#web-components)
- [Referencia de Web Components](https://jods.run/es/guides/web-components-reference.md): todas las reglas, HTML del servidor, elementos de formulario y casos límite
- [Organiza tu estado](https://jods.run/es/guides/complex-state-patterns.md) cuando la aplicación crezca
- [Qué herramienta usar](https://jods.run/es/guides/performance-best-practices.md), en una página
