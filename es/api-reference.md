# 📚 🐿️ 🦆 Referencia de la API

> Todas las funciones de jods, por import. ¿Es tu primera vez? Empieza por la [guía rápida](/tutorials/quickstart).

| Import | Qué contiene |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore), [`flush`](#flush) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/web` | [Un solo import](#web) para un componente: `jods`, `jods/element` y `jods/html` |
| `jods/history`, `jods/batch` | [Deshacer](#history), y [cambios que la línea siguiente necesita](#batch) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/live`, `jods/live/server` | [Guardar y compartir](#live) |
| `jods/stream` | [Eventos hacia un store](#stream) |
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

**Las fechas, los `Map`, los `Set` y las instancias de clases** pueden estar en un store, pero un cambio dentro de ellos no actualiza la página. Pon uno nuevo: `s.tags = new Set([...s.tags, "red"])`. Las listas y los objetos normales no necesitan ese paso, y al guardarlos siguen como son. Los objetos congelados, por ejemplo de Immer o Apollo Client, también se pueden cambiar en un store: toma una copia de ellos, y un getter pasa a ser su valor. Con Immer, dale también una copia: `s.rows = produce(json(s.rows), ...)`. Si no, congela lo que está en el store.

**Las claves Symbol** son para tus propias notas. Cambiar una no es un cambio del store: nadie se entera, y `json()` la deja fuera. Un store anidado bajo una clave Symbol conserva sus propios lectores.

En TypeScript, los tipos salen de los valores iniciales. En una lista vacía, di qué va dentro: `store({ items: [] as Item[] })`. `StoreData<T>` es el tipo del estado con las claves `computed()` como valores normales.

`structuredClone()` y `postMessage()` no aceptan una fila de un store. Dales `json(row)`.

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

// Cuando ya no lo necesites: stop()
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
- **Sigue solo lo que leyó.** Tomar `counter.user` sin leer una clave de dentro no oye `counter.user.name = "Ash"`. Lee las claves que necesitas, o no leas nada para oír cada cambio. [Qué cambiar desde la 5.x](https://jods.run/es/upgrading.md#from-version-5)
- **Una ejecución que no lee nada sigue el store entero.** Un callback que vuelve pronto, o que lanza un error antes de leer, sigue oyendo las escrituras de después. En la versión 6 una ejecución posterior así conservaba las claves que había leído antes.
- **Para ver qué ha cambiado,** guarda el último `json()`, como en [este ejemplo](/examples#-basic-usage).
- **Un error en un callback** no detiene a los demás, ni al código que hizo el cambio. Sale en la consola.
- **Algo que no es un store:** el callback se ejecuta una vez. Si lanza un error, `onUpdate()` lo lanza al momento. La versión 6 registraba el error en su lugar.
- **Los suscriptores que se escriben entre sí** se detienen después de 100 rondas en un flush e imprimen un console.error.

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
| `throttleMs` | Un solo paso para todos los cambios dentro de este tiempo, contado desde el primero. Sin él, [un turno es un paso](https://jods.run/es/time-travel-debugging.md#steps), y el texto que se escribe es un solo paso |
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

### 🔋 `batch(fn)` (`jods/batch`) {#batch}

Ejecuta `fn`. Cuando termina, todos se han enterado de sus cambios y la página está dibujada. [`flush()`](#flush) después de los cambios hace lo mismo. No necesitas ninguno de los dos para que varias escrituras cuenten como una: ya es así. Devuelve lo que devuelve `fn`.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(() => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch()` y `commitBatch()` hacen lo mismo en dos llamadas. Mira [Actualizaciones por lotes](/batch).

### 🌍 `i18n(settings, languages)` (`jods/i18n`) {#i18n}

En el store solo está el idioma. Cuando cambia `locale`, todo lo que llamó a `t()` se dibuja otra vez. `es: () => import("./locales/es.json")` carga un idioma cuando alguien lo pide. El primero se usa cuando falta un texto.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const settings = store({ locale: "en" });
const t = i18n(settings, {
  en: { hello: "Hello, {name}!" },
  es: { hello: "¡Hola, {name}!" },
});

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` tiene también `number`, `date`, `relativeTime` y `list`. Mira [Localización](/i18n).

## 💾 Guardar y compartir {#live}

Desde `jods/live` para un store en este dispositivo, y para un store que se comparte. Para el servidor, desde `jods/live/server`. La guía [Guardar y compartir](/guides/save-and-share) lo muestra todo, con las reglas para datos compartidos.

```js
import { persist } from "jods/live";

persist(settings, "settings"); // este dispositivo y sus pestañas
```

```js
import { persist, sync } from "jods/live";

persist(list, "list"); // este dispositivo y sus pestañas, también lo que el servidor aún no tiene
const server = sync(list, "/live"); // todos los demás
```

### `persist(store, key, storage?, onError?)` {#persist}

Mantiene un store en este dispositivo. Lo guardado está ahí antes de que la función vuelva, y desde entonces se guarda cada cambio. Un cambio hecho justo antes de que la página se oculte se guarda. Un cambio hecho mientras se leen esas líneas guardadas, también cuando la página vuelve de la caché, se queda. Las pestañas con la misma `key` se siguen. `storage` es `localStorage`, o `sessionStorage` si lo indicas. `onError` es `onError?: (error: Error) => void`. En tiempo de ejecución siempre recibe un `Error` cuando una línea guardada está dañada. Si la propia copia no se puede escribir, recibe primero ese `Error` de escritura y después el `Error` de la línea dañada. Si `onError` lanza un error, las demás líneas guardadas se cargan igual.

`jods/live` guarda cada cambio por separado, con claves que empiezan por `jods:`, para que `sync()` pueda enviarlo más tarde. Si una línea guardada está dañada, `persist()` copia primero esa línea en `<key>.backup` y después la informa con `onError`. La clave de la copia es la clave de persist más `.backup`, sin el prefijo `jods:`. Léela con `localStorage.getItem("todos.backup")` cuando la clave de persist es `"todos"`. Solo se guarda la primera copia. Esto cubre el JSON malo, y el JSON que no es una línea guardada, incluido `{}`, una lista `ops` mala, un `done` que no es una lista, y `{"of":123}`. Una línea dañada se copia siempre que aplicarla falla, incluida una línea como `{"all":1,"ops":0}`. `persist()` no escribe encima de la línea dañada hasta que algo cambia. Si la propia copia no se puede escribir, `onError` recibe primero ese `Error` de escritura, después el `Error` de la línea dañada, y la línea dañada se queda. Los cambios posteriores se siguen guardando. Una línea dañada de otra pestaña se copia y se informa igual, y no lanza un error.

Devuelve una función que lo termina. Su `open` es `false` mientras el almacenamiento está lleno o bloqueado, y `render()` y `onUpdate()` lo siguen. No hay opciones: [lo que no debe guardarse](/guides/save-and-share#on-this-device) va en un store propio.

### `sync(store, to)` {#sync}

Comparte un store. `to` es una de estas cosas:

- **Una dirección**, `"/live"` o `"wss://example.com/live"`, de un servidor que usa `serve()`. Vuelve a conectarse solo.
- **Una función que abre una conexión**, por ejemplo `() => new WebSocket(url, "v2")`. Lo que devuelve necesita `send(text)`, `close()` y los eventos `open`, `message` y `close`, como un `WebSocket`.
- **Un `BroadcastChannel` o un `MessagePort`**: otras ventanas y workers, sin servidor.

Devuelve una función que lo termina. Con un servidor, esa función también tiene `open` (¿hay conexión?) y `waiting` (cuántos cambios no tiene aún el servidor). `render()` y `onUpdate()` siguen los dos.

### En el servidor {#serve}

- **`persist(store, path)`** guarda el store en un archivo: `persist(list, "list.jsonl")`, antes del primer `serve()`. Si no se puede escribir en el archivo, lanza un error, así que el servidor termina y ningún cambio se pierde sin decir nada. Donde no hay archivos, acepta un objeto con `postMessage(text)` y `addEventListener()` que guarda líneas: [un ejemplo](/guides/save-and-share#where-it-runs).
- **`serve(store, socket, options?)`** para cada página que se conecta. `options.canWrite(path, value)` dice qué cambios puede hacer. Una Promise o un error cuentan como no. `options.onError(error)` recibe esos errores, en lugar de la consola.

## 🧱 Web Components

La [guía](/guides/web-components) muestra cómo se usan juntos.

### Un solo import (`jods/web`) {#web}

`jods/web` tiene todo lo de `jods`, `jods/element` y `jods/html`, así que un archivo de componente necesita un solo import. Son las mismas funciones, y el bundle no crece. Desde 7.0.

```js
import { define, html, JodsElement, store } from "jods/web";
```

Deshacer, guardar y compartir tienen sus propias entradas: `jods/history` y `jods/live`. Con `jods/h` en lugar de `jods/html`, y sin bundler, usa esas entradas: el navegador cargaría las dos.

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

**Sin clase**, para un componente que solo muestra algo: `define(name, render)`, o `define(name, props, render)`. La función es su `render()`, y `props` son sus `static props`. [Ejemplo](https://jods.run/es/guides/web-components.md#without-a-class). Desde 7.0.

```js
import { define } from "jods/element";

define("x-count", { label: "Count" }, ({ label }) => html`<p>${label}: ${counter.count}</p>`);
```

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
| Campo de clase `state = store({ ... })` | Estado de UI reactivo por elemento. Los campos normales como `open = false` no son reactivos |

**Lo que puedes usar**

| Miembro | Qué hace |
| --- | --- |
| `root` | El shadow root, o el propio elemento |
| `signal` | Un `AbortSignal` que termina cuando el elemento sale de la página. Úsalo en `onconnect()` o en un manejador, para `fetch()` y `addEventListener()` |
| `update()` | Pide un nuevo render |

Los campos normales propios de la clase no son reactivos. Prefiere `state = store({ open: false })` para el estado de la UI. O llama a `this.update()` después de cada cambio en un campo normal. Usa `_field` o `#field` para contabilidad que no debe volver a renderizar. `jods/element` avisa solo en builds de desarrollo. El aviso aparece solo si `render()` o `onrender()` leyó el campo, después le asignaste un valor y no hubo un nuevo render. Los cambios in situ como `this.items.push(x)` o `this.draft.text = "hi"` no generan aviso. El aviso añade 0 B en producción. Ver [Los campos normales de clase no son reactivos](https://jods.run/es/guides/web-components.md#own-fields-not-reactive).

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
import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

const counter = store({ count: 0 });

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
onUpdate(counter, () => render(document.body, view())); // now, and after each change
```

`html` devuelve `{ strings, values }` (`HtmlResult`). `render(container, result)` monta una vez y actualiza las zonas de inserción cuando se reutiliza la misma plantilla del sitio de llamada. Admite huecos de hijos, atributos de valor completo y parciales, `?boolean`, `.property` y `@event`. Los arrays de hijos son posicionales, salvo que el primer elemento de la plantilla de la fila tenga `key=${id}`: entonces cada fila conserva sus nodos DOM al reordenar, insertar y borrar. Solo navegador. Consulta la [guía de Web Components](/guides/web-components) para las advertencias (elementos de texto crudo, contenido de `<template>`, marcadores de comentario, Trusted Types).

¿Un servidor envía el HTML que dibuja `render()`? Importa los mismos `html` y `render` desde `jods/html/hydrate`. El primer dibujo conserva los elementos que ya están. [Qué tiene que coincidir](https://jods.run/es/guides/web-components-reference.md#static-hydrate)

En un handler escrito en la plantilla, `event` no necesita tipo en TypeScript (desde la 4.6): `@input=${(event) => (form.name = event.target.value)}`. El handler ve todos los eventos que dispara un elemento HTML, así que `event.key`, `event.deltaY`, `event.touches`, `event.clipboardData`, `event.newState`, `event.propertyName` y `event.animationName` compilan, y un error de escritura como `event.preventDefualt()` es un error. `event.target` es `any`, así que `event.target.value` sigue compilando. Una función para una propiedad, como `.format=${…}`, necesita sus propios tipos.

### 🧷 `h` (`jods/h`) {#h}

Crea un elemento HTML. Prefiere esto cuando el paquete deba seguir siendo pequeño: con tu store suma 4,00 kB, frente a 7,35 kB con `jods/html`. Los agentes de código deberían usar `jods/h` por defecto. Deja los inputs y botones en `build()`, o pierden el foco en cada render.

```js
import { store } from "jods";
import { h } from "jods/h";

const counter = store({ count: 0 });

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

`jods`, `jods/element` y `jods/live` avisan en la consola cuando una llamada no haría nada ni diría nada. Cada aviso nombra la llamada correcta y aparece una sola vez.

| Llamada | Aviso |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Pasa un objeto con claves: `store({ items: [...] })` |
| `total.value` en un `computed()` | `total()`, o `store.total` |
| `view.rows` en `const view = computed(() => ({ rows }))`, que es undefined (desde la 4.9.1) | `view().rows`, o `store.view.rows` |
| `onUpdate([1, 2], ...)` | Pasa el store completo |
| `persist("todos", s)` o `sync("/live", s)`, que lanzan un error | El store va primero: `persist(s, "todos")` |
| `ui.open = board.cards[0]`, con la tarjeta en dos stores, y un cambio en ella | Guarda solo el `id` en el otro store: solo el store por el que escribes se entera del cambio |
| Una fila nueva con el `id` 4 en una lista compartida | `id: crypto.randomUUID()`: otra persona puede dar el 4 a otra fila al mismo tiempo |
| `render()` que devuelve una lista de plantillas o HTML como texto | Devuelve ``html`...` `` |
| `define("my-app", () => ..., { size: 40 })`, o `JodsElement.define("my-app", () => ...)` | Las props van antes de la función: `define("my-app", { size: 40 }, ({ size }) => ...)`, con `define` de `jods/element` |
| `${total}` en una plantilla, que muestra el código de la función | `${total()}` |
| Un botón en un formulario sin `@submit` que recargó la página | `type="button"`, o `@submit` |
| `onUpdate(s, state => ...)`, una función con argumentos (desde la 5.0) | Lee del store: `onUpdate(s, () => s.count)` |
| Un suscriptor que cambia lo que lee, cada vez que se ejecuta (desde la 5.0) | Escríbelo solo cuando tenga que cambiar |
| Un campo propio normal que `render()` o `onrender()` leyó, luego escrito sin nuevo render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Las versiones publicadas no incluyen nada de esto. Vite (`vite dev`) y webpack (`mode: "development"`) cargan los avisos por sí solos. En Node, usa `node -C development app.js`. Sin bundler, importa `dist/index.dev.js` y `dist/element.dev.js`. El aviso de campos propios añade 0 B en producción.

Los avisos de `jods/html`, `jods/element` y `jods/web` necesitan que el bundler resuelva la condición de exportación `development`. El servidor de desarrollo de Vite lo hace. `vite build --mode development` solo sigue resolviendo producción; necesita `NODE_ENV=development`.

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

Para guardar un store, llama a [`persist()`](#persist) junto a él. No hay un hook para eso. [Más sobre `useJods`](/guides/framework-integrations), también con [React Router y Remix](/guides/remix-react-router).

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

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) con un nombre más corto: `j.object({ … })`. Instala también `zod`.
