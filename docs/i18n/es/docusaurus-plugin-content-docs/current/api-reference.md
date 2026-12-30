---
sidebar_position: 2
---

# 📚 🐿️ 🦆 Referencia de la API

Todas las funciones de jods, por import. ¿Es tu primera vez? Empieza por la [guía rápida](/tutorials/quickstart).

| Import | Qué contiene |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/history`, `jods/batch` | [Deshacer](#history), y [cambios que la línea siguiente necesita](#batch) |
| `jods/persist`, `jods/persist/local`, `/session`, `/indexeddb` | [Guardar](#persist) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/live`, `jods/live/server` | [Guardar y compartir en uno](#live) |
| `jods/sync`, `jods/stream` | [Compartir](#sync), y [eventos hacia un store](#stream) |
| `jods/i18n`, `jods/zod` | [Traducciones](#i18n), y [esquemas](#zod) |

## 🧰 Funciones principales

### 📦 `store(initialState)` {#store}

Crea un store: un objeto que lees y cambias como cualquier otro. Todo lo que lo lee se entera del cambio.

```js
import { store } from "jods";

const counter = store({ count: 0, tags: ["new"] });

counter.count++;
counter.tags.push("even");
counter.note = "Se pueden añadir claves después";
```

**Las fechas, los `Map`, los `Set` y las instancias de clases** pueden estar en un store, pero un cambio dentro de ellos no actualiza la página. Pon uno nuevo: `s.tags = new Set([...s.tags, "red"])`. Las listas y los objetos normales no necesitan ese paso, y [se guardan mejor](/state-persistence#what-is-saved).

**Las claves Symbol** son para tus propias notas. Cambiar una no es un cambio del store: nadie se entera, y `json()` la deja fuera. Un store anidado bajo una clave Symbol conserva sus propios lectores.

En TypeScript, los tipos salen de los valores iniciales. En una lista vacía, di qué va dentro: `store({ items: [] as Item[] })`. `StoreData<T>` es el tipo del estado con las claves `computed()` como valores normales.

### 📷 `json(store)`

Devuelve una copia normal del estado, con los valores `computed()` calculados y las fechas como texto.

```js
import { computed, json, store } from "jods";

const user = store({ first: "Pip", last: "Hazel", meta: { role: "scout" } });
user.full = computed(() => `${user.first} ${user.last}`);

const before = json(user);
// { first: "Pip", last: "Hazel", meta: { role: "scout" }, full: "Pip Hazel" }

user.first = "Ash";
json(user).meta === before.meta; // true: las partes sin cambios son el mismo objeto
```

No cambies lo que devuelve, porque las copias siguientes comparten partes con ella. En `render()`, lee las claves que muestras: con `json(store)`, el componente se renderiza tras cada cambio del store.

### 👂 `onUpdate(store, callback)` {#onupdate}

Ejecuta `callback` ahora, y otra vez cuando algo que leyó ha cambiado: una sola vez, cuando tu código termina, por muchos cambios que haga. Devuelve una función que lo detiene.

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0, theme: "light" });

// Lee el store: se ejecuta cuando cambia count
const stop = onUpdate(counter, () => console.log(counter.count));

// No lee nada del store: se ejecuta cuando algo ha cambiado
onUpdate(counter, () => console.log("changed"));

counter.count = 1; // se ejecutan los dos, un momento después

// Cuando ya no lo necesites:
stop();
```

```js
import { flush, onUpdate, store } from "jods";

const light = store({ on: false });
{
  using stop = onUpdate(light, () => console.log(light.on)); // se detiene al salir del bloque
  light.on = true;
  flush(); // sin esto, el bloque termina antes de que alguien se entere
}
```

- **El callback no recibe argumentos.** Lee del store. Si no lee nada, se ejecuta cuando algo ha cambiado.
- **Sigue solo lo que leyó.** Tomar `counter.user` sin leer una clave de dentro no oye `counter.user.name = "Ash"`. Lee las claves que necesitas, o no leas nada para oír cada cambio. [Qué cambiar desde la 5.x](./upgrading#from-version-5)
- **Para ver qué ha cambiado,** guarda el último `json()`, como en [este ejemplo](/examples#-basic-usage).
- **Un error en un callback** no detiene a los demás, ni al código que hizo el cambio. Sale en la consola.

### ⏱️ `flush()` {#flush}

Ejecuta ahora mismo lo que se ejecutaría un momento después: todos los callbacks, y todos los elementos que tienen algo nuevo que dibujar.

```js
import { flush, onUpdate, store } from "jods";

const counter = store({ count: 0 });
onUpdate(counter, () => console.log(counter.count)); // 0

counter.count = 1;
counter.count = 2;
flush(); // 2
```

Lo necesitas cuando la línea siguiente pide el resultado: en un test, o para dar el foco a un campo que se acaba de dibujar. En el resto de casos, no lo uses.

### 🧮 `computed(fn)`

Un valor que depende de otros. Se calcula cuando alguien lo lee, y otra vez solo después de que cambie algo que usó.

Ponlo en el objeto que das a `store()`. En JavaScript:

```js
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed(() => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

En TypeScript, `tsc --strict` también necesita el tipo de retorno, porque el callback lee `cart` mientras `cart` todavía se está creando:

```ts
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed((): number => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

También puedes dejar un `computed()` suelto fuera de un store. Llámalo como función, por ejemplo `status()` o `` `${status()}` ``:

```js
const status = computed(() =>
  cart.prices.length === 0 ? "empty" : "ready"
);

status(); // "ready"
```

Un `computed()` en un store se lee como cualquier otra clave, sin `()`. Es de solo lectura: `cart.total = 1` lanza un `TypeError`. También puede leer otros stores.

### 🔍 `diff(oldState, newState)` {#diff}

Devuelve lo que cambió, o `undefined` si no cambió nada.

```js
import { diff } from "jods/diff";

diff({ name: "Pip", age: 30 }, { name: "Pip", age: 31 });
// { age: { __old: 30, __new: 31 } }
```

Un objeto que se contiene a sí mismo aparece como `{ __circular: true }`.

### 🕰️ `history(store, options?)` (`jods/history`) {#history}

Registra cada cambio, para deshacer y rehacer. Cada paso guarda solo lo que cambió en ese turno, no una copia completa del store.

```js
import { store } from "jods";
import { history } from "jods/history";

const note = store({ text: "" });
const noteHistory = history(note);

note.text = "Acorns";
noteHistory.undo(); // ""
noteHistory.redo(); // "Acorns"
```

| Opción | Qué hace |
| --- | --- |
| `maxEntries` | Cuántos pasos de deshacer se conservan. 50 por defecto, es decir, hasta 50 pasos atrás |
| `throttleMs` | Un solo paso para todos los cambios dentro de este tiempo, contado desde el primero. Sin él, [un turno es un paso](./time-travel-debugging#steps), y el texto que se escribe es un solo paso |
| `active` | Con `false` no registra nada |

| Miembro | Qué hace |
| --- | --- |
| `undo()`, `redo()` | Un paso. Al final de la lista no pasa nada. Antes de la 4.6: `back()`, `forward()` |
| `canUndo`, `canRedo` | ¿Hay un paso? `render()` los sigue. Antes de la 4.6: `canBack`, `canForward` |
| `flush()` | Termina ahora el paso actual, por ejemplo cuando un campo de texto pierde el foco |
| `travelTo(index)` | Va a un paso. `0` es el principio. `travelTo(h.length)` es el último |
| `currentIndex`, `length` | Reactivos: dónde estás, y cuántos pasos hay (también los que `redo()` puede traer). Para un contador: `${h.currentIndex} / ${h.length}` |
| `clear()` | Olvida todos los pasos y conserva el estado actual |
| `destroy()` | Deja de registrar |

`undo`, `redo`, `travelTo`, `flush`, `clear` y `destroy` son propiedades propias de la instancia. No puedes sobrescribir `undo()` en una subclase. Asignar `h.undo = ...` en una instancia sí funciona. Compón o envuelve una instancia de `History` cuando necesites tu propio comportamiento.

Un cambio después de `undo()` borra los pasos a los que iría `redo()`. Mira [Deshacer y viajar en el tiempo](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`) {#batch}

Ejecuta `fn`. Cuando termina, todos se han enterado de sus cambios y la página está dibujada. [`flush()`](#flush) después de los cambios hace lo mismo. No necesitas ninguno de los dos para que varias escrituras cuenten como una: ya es así. Devuelve lo que devuelve `fn`.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(user, () => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch(store)` y `commitBatch()` hacen lo mismo en dos llamadas. Mira [Actualizaciones por lotes](/batch).

### 🌍 `i18n(state)` (`jods/i18n`) {#i18n}

Traducciones desde un store. Cuando cambia `locale`, se actualiza todo lo que llamó a `t()`. Puedes añadir un idioma a `messages` más tarde (por ejemplo tras `await import("./locales/es.json")`) y luego fijar `locale`; mira [Localización](/i18n) para el patrón JSON perezoso.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const i18nStore = store({
  locale: "en",
  fallback: "en",
  messages: {
    en: { hello: "Hello, {name}!" },
    es: { hello: "¡Hola, {name}!" },
  },
});
const t = i18n(i18nStore);

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` tiene también `number`, `date`, `relativeTime` y `list`. Mira [Localización](/i18n).

## 💾 Guardar {#persist}

[¿Cuál necesito?](/state-persistence#which-one) muestra las diferencias en una tabla.

### `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`) {#persist-local}

Carga el store desde `localStorage` o `sessionStorage`, y guarda después de cada cambio. Devuelve una función que guarda un cambio pendiente y se detiene.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");
// o con opciones:
// persist(settings, "app-settings", { exclude: ["fontSize"] });
```

| Opción | Tipo | Qué hace |
| --- | --- | --- |
| `key` | `string` | El nombre en el almacenamiento, si solo pasas opciones. `"jods"` por defecto |
| `include`, `exclude` | `string[]` | Claves de primer nivel que se guardan, o que se dejan fuera |
| `version`, `migrate` | `string` o `number`, `(old) => next` | `migrate` se ejecuta cuando la versión guardada es otra |
| `debounceMs` | `number` | Espera este tiempo tras el último cambio. 100 por defecto, 0 guarda enseguida |
| `validate` | `(saved) => boolean` | Solo `jods/persist/local`: con `false` o un error [no se carga nada](/state-persistence#validate-local) |
| `onError` | `(error) => void` | Falló un guardado, por ejemplo porque el almacenamiento está [lleno](/state-persistence#error-handling), o `migrate` lanzó un error. `jods/persist/local` desde la 4.8, las otras dos desde la 4.9 |

Los objetos guardados [se mezclan con tu valor inicial](/state-persistence#merge). Sin almacenamiento, por ejemplo en un servidor, no hace nada.

### `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`) {#persist-indexeddb}

Lo mismo para IndexedDB. Devuelve una promesa: espérala antes de cambiar el store.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
const stop = await persist(notes, "notes", { dbName: "my-app" });
```

Tiene las opciones de arriba, menos `validate`, y dos más:

| Opción | Tipo | Qué hace |
| --- | --- | --- |
| `dbName` | `string` | La base de datos. `"jods"` por defecto |
| `storeName` | `string` | El object store que hay en ella. `"persist"` por defecto. Se crea si falta |

**Devuelve:** una promesa de la función que guarda un cambio pendiente, se detiene y cierra la base de datos.

### `persist(storage, store, options?)` (`jods/persist`) {#persist-full}

La versión completa, para cualquier [almacenamiento](/storage-adapters), varios stores en una clave, claves anidadas y un callback para errores. **Aquí el almacenamiento va primero.**

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", token: "" });

const stop = persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ sensitiveKeys: ["token"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

[Todas las opciones](/state-persistence#configuration-options) están en la página Persistencia del estado. Con un almacenamiento asíncrono, devuelve una promesa.

| Función | Qué hace |
| --- | --- |
| `getPersisted(storage, key)` | Devuelve los datos guardados, sin cambiar ningún store |
| `clearPersisted(storage, key)` | Borra los datos guardados y sus copias |
| `isPersisted(store)` | ¿Se está guardando este store? |
| `isPersistAvailable(storage)` | ¿Se puede escribir en este almacenamiento? |

## 🧱 Web Components

La [guía](/guides/web-components) muestra cómo se usan juntos.

### `JodsElement` (`jods/element`) {#jodselement}

La clase base de los componentes. Cuando cambia algo que `render()` leyó, se ejecuta otra vez, una sola vez para varias escrituras.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  static props = { label: "Count" };

  render({ label }) {
    return html`
      <button @click=${() => counter.count++}>${label}: ${counter.count}</button>
    `;
  }
}
XCounter.define("x-counter");
```

Llama a `define()` después de la clase. Si la etiqueta ya existe, no hace nada.

**Lo que escribes**

| Miembro | Qué hace |
| --- | --- |
| `render(element)` | Devuelve `html`, un nodo del DOM o una lista de nodos. Recibe el propio elemento, así que puedes escribir `render({ label })`. Con `null` o `false` no muestra nada. Con `undefined`, la página queda como está: para código que cambia el DOM por sí mismo |
| `build(root: HTMLElement \| ShadowRoot)` | Se ejecuta una vez, antes del primer `render()`, para crear el DOM a mano |
| `onconnect()`, `ondisconnect()` | Se ejecutan cuando el elemento entra en la página o sale de ella |
| `onrender()` | Se ejecuta después de cada render, cuando los elementos nuevos están en la página. [Ejemplo](./guides/web-components#after-render). Desde la 4.6 |

**Lo que puedes configurar**

| Miembro | Qué hace |
| --- | --- |
| `static props` | Las props con sus valores iniciales. Los textos, números y booleanos también se pueden poner como atributos: `maxItems` es `max-items`. Para los tipos, desde la 4.6: `extends JodsElement<typeof MyCard.props>` |
| `static shadow` | Con `true` usa un shadow root, y los estilos de la página no entran. También acepta las opciones de `attachShadow()` |
| `static styles` | CSS para el shadow root: texto, un `CSSStyleSheet`, o una lista de ellos. Necesita `static shadow` |
| Campo de clase `state = store({ ... })` | Estado de UI reactivo por elemento. Los campos normales como `open = false` no son reactivos |

**Lo que puedes usar**

| Miembro | Qué hace |
| --- | --- |
| `root` | El shadow root, o el propio elemento |
| `signal` | Un `AbortSignal` que termina cuando el elemento sale de la página. Úsalo en `onconnect()` o en un manejador, para `fetch()` y `addEventListener()` |
| `update()` | Pide un nuevo render |

Los campos normales propios de la clase no son reactivos. Prefiere `state = store({ open: false })` para el estado de la UI. O llama a `this.update()` después de cada cambio en un campo normal. Usa `_field` o `#field` para contabilidad que no debe volver a renderizar. `jods/element` avisa solo en builds de desarrollo. El aviso aparece solo si `render()` o `onrender()` leyó el campo, después le asignaste un valor y no hubo un nuevo render. Los cambios in situ como `this.items.push(x)` o `this.draft.text = "hi"` no generan aviso. El aviso añade 0 B en producción. Ver [Los campos normales de clase no son reactivos](./guides/web-components#own-fields-not-reactive).

### `ancestor` (`jods/element`) {#ancestor}

Encuentra el ancestro más cercano por constructor o selector CSS. A diferencia de `closest()`, recorre el Shadow DOM (`parentNode` o `host`). Lanza un error cuando no hay coincidencia. El nodo de partida no cuenta como coincidencia.

```js
import { ancestor, JodsElement } from "jods/element";

const tabs = ancestor(this, XTabs); // tipado como XTabs
const host = ancestor(this, "x-tabs"); // Element
```

Una coincidencia por constructor lanza `<x-tab> must be inside <x-tabs>`, usando `customElements.getName(Target)` o el nombre de la clase. Una coincidencia por selector lanza `<x-foo> has no ancestor matching "div.wrap"`.

Pasa `{ optional: true }` para devolver `null` en su lugar:

```js
const tabs = ancestor(this, XTabs, { optional: true }); // XTabs | null
const host = ancestor(this, "x-tabs", { optional: true }); // Element | null
```

- **Los booleanos de `static props` siguen los atributos booleanos de HTML.** Un atributo ausente significa `false`. Así, `static props = { enabled: true }` pasa a `false` al montar si el atributo no está. Pon los booleanos en `false` por defecto, y usa un nombre que sea positivo cuando el atributo está, como `disabled: false` o `open: false`.
- **Las listas y los objetos de `static props`** los comparten todos los elementos. Pon uno nuevo, `this.items = [...this.items, item]`, o usa un store: `state = store({ items: [] })`.
- **En desarrollo,** jods avisa en la consola de los errores habituales.

### 📄 `html` / `render` (`jods/html`)

HTML en tu JavaScript. En la página solo se actualiza lo que cambió. Devuélvelo desde `render()` en un `JodsElement`, o ponlo en cualquier sitio con `render(container, …)`. Esta es la opción habitual para quien escribe componentes a mano.

`@submit` evita que la página se recargue, salvo que el formulario tenga un `action` o un `method`.

```js
import { html, render } from "jods/html";

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
render(document.body, view());
```

`html` devuelve `{ strings, values }` (`HtmlResult`). `render(container, result)` monta una vez y actualiza las zonas de inserción cuando se reutiliza la misma plantilla del sitio de llamada. Admite huecos de hijos, atributos de valor completo y parciales, `?boolean`, `.property` y `@event`. Los arrays de hijos son posicionales, salvo que el primer elemento de la plantilla de la fila tenga `key=${id}`: entonces cada fila conserva sus nodos DOM al reordenar, insertar y borrar. Solo navegador. Consulta la [guía de Web Components](/guides/web-components) para las advertencias (elementos de texto crudo, contenido de `<template>`, marcadores de comentario, Trusted Types).

¿Un servidor envía el HTML que dibuja `render()`? Importa los mismos `html` y `render` desde `jods/html/hydrate`. El primer dibujo conserva los elementos que ya están. [Qué tiene que coincidir](./guides/web-components-reference#static-hydrate)

En un handler escrito en la plantilla, `event` no necesita tipo en TypeScript (desde la 4.6): `@input=${(event) => (form.name = event.target.value)}`. Lo que lees del evento no se comprueba, a menos que le des un tipo: `(event: KeyboardEvent) => …`. Una función para una propiedad, como `.format=${…}`, necesita sus propios tipos.

### 🧷 `h` (`jods/h`) {#h}

Crea un elemento HTML. Prefiere esto cuando el paquete deba seguir siendo pequeño: con tu store suma 5,15 kB, frente a 8,33 kB con `jods/html`. Los agentes de código deberían usar `jods/h` por defecto. Deja los inputs y botones en `build()`, o pierden el foco en cada render.

```js
import { h } from "jods/h";

h("button", { type: "button", onclick: () => counter.count++ }, "+");
h("p", null, "Sin props, solo texto");
```

| En el segundo argumento | Qué hace |
| --- | --- |
| `onclick: fn` | Escucha un evento. El nombre va en minúsculas |
| `".value": "b"` | Pone una propiedad, cuando los hijos ya están |
| `class: "card"` | Todo lo demás es un atributo |

Los hijos que son `null`, `undefined`, `true` o `false` se dejan fuera. Nunca pongas texto de otras personas en `.innerHTML` ni en un `onclick` entre comillas.

### `reconcileList` (`jods/list`)

Auxiliar opcional de listas con clave. Impórtalo desde `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  item => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

Solo para DOM creado a mano. Con `html`, usa `key=${item.id}`.

- `ul` debe contener solo estas filas.
- La última función recibe la fila que ya existe para esta clave, o nada. Devuelve la fila: un elemento o un nodo de texto.
- Las filas conservan el foco y lo escrito cuando cambia el orden. Un elemento sin clave, o con una clave repetida, se deja fuera.

## 🔎 Avisos en desarrollo {#development-hints}

Desde la versión 4.6, `jods`, `jods/element` y `jods/persist/local` avisan en la consola cuando una llamada no haría nada ni diría nada. Cada aviso nombra la llamada correcta y aparece una sola vez.

| Llamada | Aviso |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Pasa un objeto con claves: `store({ items: [...] })` |
| `total.value` en un `computed()` | `total()`, o `store.total` |
| `view.rows` en `const view = computed(() => ({ rows }))`, que es undefined (desde la 4.9.1) | `view().rows`, o `store.view.rows` |
| `onUpdate(s.items, ...)` | Pasa el store completo |
| `persist("todos", s)` de `jods/persist/local`, que lanza un error | `persist(s, "todos")` |
| `persist(localStorage, [a, b])`, cuando los dos stores tienen una clave con valores distintos (desde la 4.9) | Otro nombre para la clave en un store, o un `persist()` para cada store, con su propia `key` |
| `render()` que devuelve una lista de plantillas o HTML como texto | Devuelve ``html`...` `` |
| `define("my-app", () => ...)` | Una clase: `class MyApp extends JodsElement` |
| `${total}` en una plantilla, que muestra el código de la función | `${total()}` |
| Un botón en un formulario sin `@submit` que recargó la página | `type="button"`, o `@submit` |
| `onUpdate(s, state => ...)`, una función con argumentos (desde la 5.0) | Lee del store: `onUpdate(s, () => s.count)` |
| Un suscriptor que cambia lo que lee, cada vez que se ejecuta (desde la 5.0) | Escríbelo solo cuando tenga que cambiar |
| Un campo propio normal que `render()` o `onrender()` leyó, luego escrito sin nuevo render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Las versiones publicadas no incluyen nada de esto. Vite (`vite dev`) y webpack (`mode: "development"`) cargan los avisos por sí solos. En Node, usa `node -C development app.js`. Sin bundler, importa `dist/index.dev.js` y `dist/element.dev.js`. El aviso de campos propios añade 0 B en producción.

## 🔌 Integración con frameworks {#framework-integration}

### ⚛️ React y Preact (`jods/react`, `jods/preact`) {#react}

Desde `jods/react`, `const state = useJods(store)` devuelve el estado. Sin selector, el componente solo se vuelve a renderizar cuando cambia un valor que leyó. Las claves anidadas siguen la misma regla que `computed()` y `onUpdate()`. Leer `state.user.name` no vuelve a renderizar cuando cambia `user.age`. Reemplazar `user` sí. Tomar `state.user` sin leer una clave de dentro no sigue `user.name = "Ash"`. `Object.keys(state.user)`, `"age" in state.user` y `{ ...state.user }` siguen las claves string que se añaden o se borran. Las claves Symbol no cuentan. Ver [Claves Symbol](#store). Solo cuentan las lecturas durante el render. Una lectura en un efecto o en un manejador de clic no cuenta.

`useJods(store, selector)` vuelve a renderizar cuando cambia el valor seleccionado. Con `(s) => s.user`, una escritura en su sitio como `user.age = 2` vuelve a renderizar el componente. Una escritura en una clave no relacionada no lo hace.

Desde `jods/preact`, `useJods(store)` devuelve el estado y sigue las mismas reglas que React sin selector. `useJods` de Preact no tiene selector.

En React y en Preact, `json(state)` con el valor de `useJods()` lo lee todo, así que el componente se vuelve a renderizar tras cualquier cambio, también los anidados. Úsalo solo cuando quieras eso.

Lee de ahí, y escribe en el store:

```jsx
import { store } from "jods";
import { useJods } from "jods/react"; // o "jods/preact"

const counter = store({ count: 0 });

function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

`usePersist(storage, store, options?)` inicia el [`persist()`](#persist-full) completo después del primer render y devuelve `{ isLoading, error, clear }`. Mira [React y Preact](/state-persistence#framework-integration), y [más sobre los dos hooks](/guides/framework-integrations). En [React Router y Remix](/guides/remix-react-router) usas los mismos dos.

## 📡 Datos de fuera

### 🔗 `sync(to, store)` (`jods/live`) {#live}

Mantiene un store al día con un dispositivo, otras pestañas y un servidor. La guía [Guardar y compartir](/guides/save-and-share) lo muestra todo, con las reglas para datos compartidos.

```js
import { sync, saved } from "jods/live";

sync(saved("list"), list); // este dispositivo y sus pestañas
const server = sync("/live", list); // todos los demás
```

`to` es uno de estos:

- **Una dirección**, `"/live"` o `"wss://example.com/live"`. Vuelve a conectarse por sí solo.
- **`saved(key, storage?)`**: `localStorage`, o el almacenamiento que indiques.
- **Un `BroadcastChannel` o un `MessagePort`**: otras ventanas y workers.
- **Una función que abre una conexión**, por ejemplo `() => new WebSocket(url, "v2")`.

Devuelve una función que lo termina. Con un servidor, esa función tiene también `open` (¿hay conexión?) y `waiting` (cuántos cambios no tiene aún el servidor). `render()` y `onUpdate()` siguen ambos.

**En el servidor**, desde `jods/live/server`:

- **`serve(socket, store, options?)`** para cada página que se conecta. `options.canWrite(path, value)` dice qué cambios puede hacer. Una promesa o un error cuentan como no. `options.onError(error)` recibe esos errores, en lugar de la consola.
- **`file(path)`** guarda el store en un archivo: `sync(file("list.jsonl"), list)`, antes del primer `serve()`. Si no se puede escribir en el archivo, lanza un error, así que el servidor termina y ningún cambio se pierde en silencio.

### `stream(source, store, options?)` (`jods/stream`) {#stream}

Pone en un store los mensajes de una fuente: un `WebSocket`, `EventSource`, `BroadcastChannel`, un iterable asíncrono o una función. Devuelve una función que lo detiene.

```js
import { store } from "jods";
import { fromLineStream, stream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: event => JSON.parse(event.data),
});

// Un objeto JSON por línea, desde fetch()
const response = await fetch("/api/events");
stream(fromLineStream(response.body), chat, { into: "messages" });
```

Mira [Streaming](/streaming).

### 🔄 `sync(socket, store, options?)` (`jods/sync`) {#sync}

Mantiene un store igual en varias pestañas o en varios ordenadores. Mira [Sincronizar un store](/sync/framework-integration) y [sus opciones](/sync/api-reference). Cuando dos personas editan el mismo campo o texto a la vez, o editan sin conexión y vuelven a conectar, mira [Yjs + Jods](/guides/yjs-crdt).

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) con un nombre más corto: `j.object({ … })`. Instala también `zod`.
