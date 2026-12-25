# 📚 🐿️ 🦆 Referencia de la API

> Todas las funciones de jods, por import. ¿Es tu primera vez? Empieza por la [guía rápida](/tutorials/quickstart).

| Import | Qué contiene |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore), [`diff`](#diff) |
| `jods/element`, `jods/html`, `jods/h`, `jods/list` | [Web Components](#jodselement) |
| `jods/history`, `jods/batch` | [Deshacer](#history), y [varias escrituras como una](#batch) |
| `jods/persist`, `jods/persist/local`, `/session`, `/indexeddb` | [Guardar](#persist) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/sync`, `jods/stream` | [Compartir](#sync), y [eventos hacia un store](#stream) |
| `jods/i18n`, `jods/zod` | [Traducciones](#i18n), y [esquemas](#zod) |
| `jods/react-router`, `jods/remix` | [Loaders y formularios](#remix) |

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

El store tiene además tres métodos:

| Método | Qué hace |
| --- | --- |
| `setState(part)` | Escribe varias claves. Se salta las claves `computed()`. Devuelve `{ changedKeys, prevState, currentState }`, o `null` si no cambió nada |
| `subscribe(fn, { skipInitialCall? })` | Lo mismo que [`onUpdate`](#onupdate). Con `skipInitialCall: true`, `fn` no se ejecuta al principio |
| `getState()` | El propio objeto de estado, con las claves `computed()` como funciones. Casi siempre te conviene [`json(store)`](#-jsonstore) |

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

No cambies lo que devuelve, porque las copias siguientes comparten partes con ella. En `render()`, lee el propio store; si no, el componente se pierde los cambios siguientes.

### 👂 `onUpdate(store, callback)` {#onupdate}

Ejecuta `callback` ahora, y otra vez después de cada cambio en algo que leyó. Devuelve una función que lo detiene.

```js
import { diff, onUpdate, store } from "jods";

const counter = store({ count: 0, theme: "light" });

// Lee el store: se ejecuta cuando cambia count
const stop = onUpdate(counter, () => console.log(counter.count));

// Solo lee sus argumentos: se ejecuta después de cada cambio
onUpdate(counter, (now, before) => console.log(diff(before, now)));

counter.count = 1;
stop();
```

- **La primera vez** recibe dos veces el mismo estado, así que ahí `diff()` es `undefined`.
- **Los argumentos son copias normales.** jods no puede ver qué lees en ellas. [Más sobre esto](/fine-grained-reactivity#read-the-store).
- **Las claves `computed()`** de los argumentos solo se calculan en el primer nivel. Un callback se entera de un valor calculado que usa otro store solo si lee ese valor del store.
- **Un error en un callback** no detiene a los demás. Se lanza después, en la línea que hizo el cambio.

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
import { diff } from "jods";

diff({ name: "Pip", age: 30 }, { name: "Pip", age: 31 });
// { age: { __old: 30, __new: 31 } }
```

Un objeto que se contiene a sí mismo aparece como `{ __circular: true }`.

### 🕰️ `history(store, options?)` (`jods/history`) {#history}

Registra cada cambio, para deshacer y rehacer.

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
| `maxEntries` | Cuántos estados se conservan, contando el actual. 50 por defecto, es decir, 49 pasos atrás |
| `throttleMs` | Un solo paso para todos los cambios dentro de este tiempo, contado desde el primero. Sin él, cada escritura es un paso, y el [texto que se escribe](https://jods.run/es/time-travel-debugging.md#steps) es un solo paso |
| `active` | Con `false` no registra nada |
| `debug` | Escribe más en la consola |

| Miembro | Qué hace |
| --- | --- |
| `undo()`, `redo()` | Un paso. Al final de la lista no pasa nada. Antes de la 4.6: `back()`, `forward()` |
| `canUndo`, `canRedo` | ¿Hay un paso? `render()` los sigue. Antes de la 4.6: `canBack`, `canForward` |
| `flush()` | Termina ahora el paso actual, por ejemplo cuando un campo de texto pierde el foco |
| `travelTo(index)`, `currentIndex` | Va a un paso, y dice dónde estás |
| `entries` | Los pasos: `{ state, timestamp, diff }` |
| `clear()` | Olvida todos los pasos y conserva el estado actual |
| `destroy()` | Deja de registrar |

Un cambio después de `undo()` borra los pasos a los que iría `redo()`. Mira [Deshacer y viajar en el tiempo](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`) {#batch}

Varias escrituras cuentan como una: los callbacks de `onUpdate` se ejecutan una vez, y `history` registra un paso. Devuelve lo que devuelve `fn`.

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

Traducciones desde un store. Cuando cambia `locale`, se actualiza todo lo que llamó a `t()`.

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

const settings = store({ theme: "light", token: "" });

const stop = persist(localStorage, settings, {
  key: "app-settings",
  sensitiveKeys: ["token"],
  onError: (error, operation) => console.error(operation, error),
});
```

[Todas las opciones](/state-persistence#configuration-options) están en la página Persistencia del estado. Con un almacenamiento asíncrono, devuelve una promesa.

| Función | Qué hace |
| --- | --- |
| `getPersisted(storage, key)` | Devuelve los datos guardados, sin cambiar ningún store |
| `clearPersisted(storage, key)` | Borra los datos guardados y su copia |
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
| `onrender()` | Se ejecuta después de cada render, cuando los elementos nuevos están en la página. [Ejemplo](https://jods.run/es/guides/web-components.md#after-render). Desde la 4.6 |

**Lo que puedes configurar**

| Miembro | Qué hace |
| --- | --- |
| `static props` | Las props con sus valores iniciales. Los textos, números y booleanos también se pueden poner como atributos: `maxItems` es `max-items`. Para los tipos, desde la 4.6: `extends JodsElement<typeof MyCard.props>` |
| `static shadow` | Con `true` usa un shadow root, y los estilos de la página no entran. También acepta las opciones de `attachShadow()` |
| `static styles` | CSS para el shadow root: texto, un `CSSStyleSheet`, o una lista de ellos. Necesita `static shadow` |
| `static hydrate` | Con `true` adopta el HTML del servidor que coincide al conectar cuando `html` viene de `jods/html/hydrate`, conecta los eventos de la plantilla y parchea esos nodos in situ. [Cuándo usarlo](https://jods.run/es/guides/web-components-reference.md#static-hydrate) |
| `store`, `stores` | Stores que seguir, para código que `render()` no ve. Rara vez hace falta |

**Lo que puedes usar**

| Miembro | Qué hace |
| --- | --- |
| `root` | El shadow root, o el propio elemento |
| `signal` | Un `AbortSignal` que termina cuando el elemento sale de la página. Úsalo en `onconnect()` o en un manejador, para `fetch()` y `addEventListener()` |
| `update()` | Pide un nuevo render |

- **Los booleanos de `static props` siguen los atributos booleanos de HTML.** Un atributo ausente significa `false`. Así, `static props = { enabled: true }` pasa a `false` al montar si el atributo no está. Pon los booleanos en `false` por defecto, y usa un nombre que sea positivo cuando el atributo está, como `disabled: false` o `open: false`.
- **Las listas y los objetos de `static props`** los comparten todos los elementos. Pon uno nuevo, `this.items = [...this.items, item]`, o usa un store: `state = store({ items: [] })`.
- **En desarrollo,** jods avisa en la consola de los errores habituales.

### 🧷 `h` (`jods/h`) {#h}

Crea un elemento HTML.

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

### 📄 `html` / `render` (`jods/html`)

HTML en tu JavaScript. En la página solo se actualiza lo que cambió. Devuélvelo desde `render()` en un `JodsElement`, o ponlo en cualquier sitio con `render(container, …)`.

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

Para `static hydrate = true`, importa el mismo `html` y `render` desde `jods/html/hydrate`. Esa entrada puede adoptar el HTML del servidor que coincide. `jods/html` sigue siendo el valor por defecto para las apps que no hidratan.

En un handler escrito en la plantilla, `event` no necesita tipo en TypeScript (desde la 4.6): `@input=${(event) => (form.name = event.target.value)}`. Lo que lees del evento no se comprueba, a menos que le des un tipo: `(event: KeyboardEvent) => …`. Una función para una propiedad, como `.format=${…}`, necesita sus propios tipos.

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
| `json()` con un valor antiguo, porque un objeto está en dos claves (desde la 4.7) | Guarda su id: `list.selectedId = row.id` |

Las versiones publicadas no incluyen nada de esto. Vite (`vite dev`) y webpack (`mode: "development"`) cargan los avisos por sí solos. En Node, usa `node -C development app.js`. Sin bundler, importa `dist/index.dev.js` y `dist/element.dev.js`.

## 🔌 Integración con frameworks {#framework-integration}

### ⚛️ React y Preact (`jods/react`, `jods/preact`) {#react}

`useJods(store)` devuelve el estado, y renderiza el componente después de cada cambio del store. Lee de ahí, y escribe en el store:

```jsx
import { store } from "jods";
import { useJods } from "jods/react"; // o "jods/preact"

const counter = store({ count: 0 });

function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

`usePersist(storage, store, options?)` inicia el [`persist()`](#persist-full) completo después del primer render y devuelve `{ isLoading, error, clear }`. Mira [React y Preact](/state-persistence#framework-integration), y [más sobre los dos hooks](/guides/framework-integrations).

### 🧭 React Router y Remix (`jods/react-router`, `jods/remix`) {#remix}

`defineStore()` pone un loader, manejadores de formularios y un esquema junto a un store, y `useJods()` da a una ruta su estado y sus formularios. Mira [React Router](/react-router) y [sus funciones](/react-router/api-reference), o [Remix](/remix) y [sus funciones](/remix/api-reference).

## 📡 Datos de fuera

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
