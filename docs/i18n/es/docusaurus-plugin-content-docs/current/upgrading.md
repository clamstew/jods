---
title: Actualizar a la versión 7
description: Qué cambiar al pasar una aplicación a jods 7
---

# Actualizar a la versión 7 {#upgrading-to-version-7}

```bash
npm install jods@7
```

Casi todo el código de la versión 6 funciona tal cual. Dos cosas son distintas:

- **Un store es solo sus datos.** `todos.subscribe()` y `todos.getState()` ya no existen.
- **Quien escucha se entera una vez, cuando tu código ha terminado.** En la versión 6, cada asignación llamaba a los suscriptores antes de que se ejecutara la línea siguiente.

## Desde la versión 6 {#from-version-6}

Estos lanzan un error, y TypeScript los muestra:

| Escribes | Escribe en su lugar |
| --- | --- |
| `todos.subscribe(fn)` | `onUpdate(todos, fn)` |
| `todos.subscribe(fn, { skipInitialCall: true })` | `onUpdate(todos, fn)`, y [salta la primera ejecución](#skip-first) tú mismo |
| `todos.getState()` | `json(todos)`. Es una copia, y un `Date` sale en ella como texto. Léelo del store, `todos.due` |
| `createDebugger()` de `jods/react` | Nada. Solo dibujaba un `<div>` vacío. Para ir adelante y atrás por los cambios, usa [`history()`](./time-travel-debugging) |

```js
// versión 6
todos.subscribe(() => console.log(todos.count));
```

```js
// 7.0
import { onUpdate } from "jods";
onUpdate(todos, () => console.log(todos.count));
```

`onUpdate(plain, fn)` ejecuta `fn` una vez. Si `fn` lanza un error, `onUpdate()` lo lanza al momento. La versión 6 registraba el error en su lugar. Pasa un store de `store({ ... })`.

```js
// versión 6: registra el error
onUpdate({ count: 0 }, () => {
  throw new Error("no");
});
```

Una ejecución posterior de `onUpdate()` que no lee nada sigue el store entero. En la versión 6 conservaba las claves de la ejecución anterior.

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // ejecuta el callback
flush();
```

### Estos no dan error {#no-error}

| Tienes | Qué cambia en la 7.0 |
| --- | --- |
| Una línea que necesita lo que un suscriptor hizo por la línea anterior | El suscriptor aún no se ha ejecutado. Llama a `flush()` de `jods` en medio. Ejecuta todos los suscriptores y dibuja todos los elementos al momento. Los tests son los que más lo necesitan |
| `todos.count = 1; stop();` | El suscriptor ya no se entera de ese cambio. Si debe enterarse, llama a `flush()` antes de `stop()` |
| `try { todos.count = 1 } catch …`, para un error en un suscriptor | La asignación ya no lo lanza. Está en la consola, y los demás suscriptores se ejecutan |
| Dos suscriptores que escriben lo que el otro lee | Se detiene después de 100 rondas en un flush, compartidas por esos suscriptores, e imprime un console.error. En la versión 6 se detenían sin mensaje |
| Una ejecución de `onUpdate()` que no lee nada, como en `if (paused) return` | Sigue el store entero, así que una escritura posterior aún la ejecuta. En la versión 6 una ejecución posterior así conservaba las claves que había leído antes |
| `store = todos` o `stores = [todos]` en un elemento | Bórralo. Un elemento sigue lo que lee su `render()` |
| Una variable normal en `render()`, como en `if (!ready) return null` | Si `render()` no lee nada de un store, nada lo vuelve a dibujar. Pon `ready` en un store, o llama a `this.update()` |
| Un `render()` que escribe una clave del store que leyó, pone un atributo observado, o llama a `this.update()` | Pinta como mucho 3 veces. En la versión 6 pintaba una vez. En desarrollo, una clave del store que `render()` escribe muestra `[jods] render() changes "n", which it also reads, each time it runs. It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change.` |
| Un `render()` que sigue pidiendo dibujar | Pinta como mucho 3 veces. En la versión 6 se detenía tras 8 pintados, y la consola mostraba `[jods/element] render spin cap`. La versión 7 no avisa en producción. La build de desarrollo muestra `[jods] render() asks for a new drawing each time it runs: with this.update(), or by setting an attribute of observedAttributes. It ran twice and then stopped.` |
| `store = other`, con un store de otra librería | Ya no se sigue. [Escúchalo tú mismo](#other-store) |
| `static hydrate = true` | Bórralo. Con `html` de `jods/html/hydrate`, cada elemento adopta el HTML que ya está ahí |
| Un atributo compuesto en `jods/html`, como `class="row ${names}"` | Los objetos, arrays y Dates de ese atributo guardan su último texto. Un Date cambiado en el sitio ahora actualiza el atributo. Si algo fuera de jods cambia `class` y el array enlazado no ha cambiado, jods ya no vuelve a poner la clase |
| Un Symbol usado como texto en `jods/html` | Se muestra como `Symbol(description)` en lugar de lanzar un error |
| `batch()`, para que los suscriptores se ejecuten una vez | Ya no hace falta para eso. Novedad: cuando termina, la página también está dibujada. Úsalo donde la línea siguiente necesita la página nueva, por ejemplo para enfocar un campo nuevo |
| `batch(store, fn)` y `beginBatch(store)` | `batch(fn)` y `beginBatch()`. El argumento del store ya no está |
| `useJods()` u `onUpdate()` que lee un elemento de una lista | Se ejecuta cuando cambia cualquier lugar de esa lista, así que algo más a menudo |
| `jobs.shift() === job`, o `structuredClone(jobs.shift())` | Lo que devuelven `shift()`, `pop()` y `splice()` sigue siendo parte del store, igual que `jobs[0]`. Puedes cambiarlo y volver a ponerlo. Compara un `id`, y usa `json(row)` para una copia |
| `store()` con un Proxy anidado cuyas trampas lanzan un error | En la compilación de producción, `store()` vuelve. El error sale del primer uso del store |

En producción, `store()` copia las propiedades de la raíz y espera al primer uso para inspeccionar el estado anidado tal como está entonces. Una lectura, una escritura, listar las claves, `in`, `onUpdate()`, `json()` y un `batch()` que usa el store cuentan como ese uso. Los errores al leer las propiedades de la raíz siguen ocurriendo en `store()`. Si la inspección lanza un error, una lectura, una escritura, listar las claves, `in`, `onUpdate()`, `json()` o un `batch()` que usa el store lanzan ese error hasta que el estado se puede inspeccionar. El store nunca funciona a medio inicializar. Cuando la inspección termina bien, se copian las partes congeladas o selladas y se enlazan los stores anidados. Los getters de los índices de un array, y de los objetos congelados o sellados, se ejecutan en el primer uso; los getters de los demás objetos no. Cuando jods se ejecuta desde el código fuente, `store()` avisa de un valor anidado que JSON no puede guardar, como un `Map` o un `Set`, y no lanza un error por ese valor. Una trampa anidada, o un índice de array que lea la comprobación, puede lanzar un error, y entonces `store()` lanza ese error. Las compilaciones de desarrollo publicadas (`dist/*.dev.js` y `dist/*.dev.cjs`) de `jods` y `jods/web` ejecutan la misma comprobación antes de crear el store. Avisan, y no lanzan un error por un `Map` o un `Set`. Si esa comprobación lanza un error, la compilación de desarrollo ignora el error y crea el store. Las compilaciones de producción no incluyen la comprobación y no avisan.

En la compilación de desarrollo, `store()` mira el store nuevo, y esa mirada es el primer uso. Si la inspección lanza un error, esa mirada no lo vuelve a lanzar.

Antes, en la versión 6, `store()` volvía, y leer otra clave no inspeccionaba el Proxy anidado. Listar sus claves sí:

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // 0
Object.keys(todos.rows); // lanza un error
```

En la 7.0, la compilación de producción inspecciona en la primera lectura:

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // lanza un error
```


Una ejecución que no lee nada sigue el store entero.
En la versión 6 una ejecución posterior que volvía pronto conservaba las claves de la ejecución anterior:

```js
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
onUpdate(todos, () => {
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // la 7.0 ejecuta el callback. En la versión 6 no lo hacía
flush();
```

Una ejecución posterior que lee una clave sigue solo lo que vuelve a leer. En la 6.2.6 y en la 7.0, una ejecución posterior que solo lee `a` no se entera de `b`.

```js
// versión 6
import { onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
todos.b = 1; // no ejecuta el callback: esta ejecución solo lee a
```

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
flush();
todos.b = 1; // no ejecuta el callback: esta ejecución solo lee a
flush();
```

### `batch()` y `beginBatch()` no toman un store {#batch-no-store}

En la versión 6, `batch()` y `beginBatch()` tomaban un store. Ese argumento solo se comprobaba. Tenía que ser la raíz de un store. Un lote ya cubría todos los stores escritos en él. El TypeError `batch expects a jods store root` ya no está. `commitBatch()` nunca tomó un store.

La compilación de desarrollo de `jods/batch` comprueba `batch()`. Llamar a `batch(store, fn)` lanza entonces `TypeError: batch() takes only a function: use batch(fn)`. La compilación de producción omite la comprobación, así que añade 0 B. `batch(store, fn)` usa el store como la función. Un store no es una función, así que la llamada lanza un TypeError. La función que va después del store no se ejecuta. `beginBatch(store)` ignora el store y abre un lote.

```js
// versión 6
batch(cart, () => {
  cart.items = [];
});
beginBatch(cart);
```

```js
// 7.0
batch(() => {
  cart.items = [];
});
beginBatch();
```

### Saltar la primera ejecución {#skip-first}

`onUpdate()` siempre se ejecuta una vez al principio, porque esa ejecución muestra lo que lee:

```js
import { json, onUpdate, store } from "jods";

const form = store({ name: "" });

let started = false;
onUpdate(form, () => {
  const data = json(form); // también en la primera ejecución, para que se siga
  if (started) send(data);
});
started = true;
```

### Un store de otra librería {#other-store}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class CartCount extends JodsElement {
  onconnect() {
    this.stop = cart.subscribe(() => this.update());
  }

  ondisconnect() {
    this.stop();
  }

  render() {
    return html`${cart.getState().count}`;
  }
}
```

### Guardar y compartir {#save-and-share}

La 7.0 trae `jods/live` para guardar y compartir. Un store que solo está en este dispositivo usa `persist(store, key)` de `jods/live`. `{ persist }` de `jods/live` añade 7,01 kB (7.013 B) encima de `{ store }` (2.522 B). El `jods/persist` pequeño añadía 1,87 kB. `{ persist, sync }` de `jods/live` añade 7,76 kB (7.760 B) encima de `{ store }`.

| En la 6.x | En la 7.0 |
| --- | --- |
| `persist(todos, "todos")` de `jods/persist/local` | Lo mismo desde `jods/live` |
| `jods/persist/session` | `persist(todos, "todos", sessionStorage)` de `jods/live`. Las claves guardadas están en `sessionStorage` |
| `jods/persist/indexeddb`, o un almacenamiento de `jods/persist/adapters` | `localStorage`, si son menos de 5 MB. Para tu propio servidor, `sync()`. No hay migración para IndexedDB ni para un adaptador propio |
| `persist(localStorage, [user, cart], { key })` de `jods/persist` | `persist(user, "user")` y `persist(cart, "cart")`. No hay migración para varios stores con una sola clave |
| `usePersist()` | `persist()` junto al store. Si tu servidor genera el HTML: `useEffect(() => persist(todos, "todos"), [])` |
| `include`, `exclude`, `filter` de `jods/persist/filter`, `NEVER_PERSIST` | Un store propio para [lo que no debe guardarse](./guides/save-and-share#on-this-device) |
| `getPersisted()` | Lee el JSON guardado: `JSON.parse(localStorage.getItem("todos"))` |
| `isPersistAvailable()` | [`open`](./guides/save-and-share#on-this-device) de lo que devuelve `persist()` es `false` mientras no se puede guardar nada |
| `version` y `migrate` | [Cambia los datos](./guides/save-and-share#on-this-device) después de `persist()`. Si `version` está en el JSON guardado, borra esa clave después de tomar los datos |
| `validate` | Pon los valores iniciales en una función y comprueba después de `persist()`: `if (!Array.isArray(board.cards)) Object.assign(board, start())` |
| La copia de datos dañados, `todos.backup` | `persist()` copia primero una línea dañada en `<key>.backup` y después la informa con `onError`. La clave de la copia es la clave de persist más `.backup`, sin el prefijo `jods:`. Léela con `localStorage.getItem("todos.backup")`. Solo se guarda la primera copia. Esto cubre el JSON malo, y el JSON que no es una línea guardada, incluido `{}`, una lista `ops` mala, un `done` que no es una lista, y `{"of":123}`. Una línea dañada se copia siempre que aplicarla falla, incluida una línea como `{"all":1,"ops":0}`. No escribe encima de la línea dañada hasta que algo cambia. Si la propia copia no se puede escribir, `onError` recibe primero ese `Error` de escritura, después el `Error` de la línea dañada, y la línea dañada se queda. Los cambios posteriores se siguen guardando. |
| Sin clave, como `persist(todos)` | Hace falta una clave. La versión 6 usaba `"jods"`. `persist(todos, "jods")` de `jods/live` no carga ese JSON. [Tómalo](#saved-data) |
| `debounceMs`, `throttleMs` | Nada. Se guarda cuando termina el código que cambia algo |
| `onError` | `persist(todos, "todos", localStorage, onError)` de `jods/live`. `onError` es `onError?: (error: Error) => void`. En tiempo de ejecución siempre recibe un `Error` cuando una línea guardada está dañada. Si la propia copia no se puede escribir, recibe primero ese `Error` de escritura y después el `Error` de la línea dañada. Si `onError` lanza un error, las demás líneas guardadas se cargan igual. [`open`](./guides/save-and-share#on-this-device) de lo que devuelve `persist()` es `false` mientras no se puede guardar nada |
| `clearPersisted()` | Quita las claves que empiezan por `jods:` y terminan en `/todos`, quita también `todos.backup`, y después `location.reload()`. Si el mismo clic también cambia datos, llama antes a `flush()` |
| Una prueba en Node que guarda | Necesita una página, por ejemplo de `jsdom` o `linkedom`. Donde no hay `document`, `persist()` no hace nada |
| `sync(socket, todos)` de `jods/sync`, y un servidor que reenvía los mensajes | `sync(todos, "/live")` en la página, y `serve(todos, socket)` de `jods/live/server` en el servidor |
| `protect`, `allowKeys`, `validateSchema` | [`canWrite`](./guides/save-and-share#who-may) en el servidor. Lo que otros no deben ver va en otro store |
| `sync(new BroadcastChannel("todos"), todos)`, `syncWithBroadcastChannel()` | `persist()` solo ya lo hace, o `sync(todos, new BroadcastChannel("todos"))` |
| `createEncryptedStorage()` | No hay sustituto |

Una llamada de 6.x con `validate` y `onError`, escrita para 7.0:

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const start = () => ({ cards: [], view: "board" });
const board = store(start());

const saved = persist(board, "board"); // antes: persist(board, "board", { validate, onError, debounceMs: 300 })
if (globalThis.document) {
  const old = localStorage.getItem("board");
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(board, data); // sustituye los objetos anidados. En la 6.x, persist() los fusionaba
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(board, gone);
      if (Array.isArray(board.cards)) {
        flush();
        if (saved.open) localStorage.removeItem("board");
      }
    } catch {}
  }
}
if (!Array.isArray(board.cards)) Object.assign(board, start()); // antes: validate. Si cards no es una lista, vuelven los valores iniciales
// antes: onError. En render(): saved.open ? "" : "No guardado"
```

#### Lo que guardó la versión 6 {#saved-data}

`persist()` de `jods/live` no carga lo que la versión 6 guardó como JSON con la misma clave. Tampoco carga dos stores que se guardaron con una sola clave, ni lo que guardó `jods/persist/indexeddb` o un adaptador propio. No hay migración para eso, ni para varios stores con una sola clave. `createEncryptedStorage()` no tiene sustituto. Si usaste `version`, el store la tiene ahora como una clave: borra `version` después de tomar los datos. Una clave con la que empieza el código y que alguien borró no vuelve después de recargar. En la versión 6 volvía. Si guardaste con `sessionStorage`, lee y quita la clave antigua ahí.

Esto toma una vez lo que guardó la versión 6 o el `jods/persist` pequeño:

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const todos = store({ list: [], title: "" });

const saved = persist(todos, "todos");

if (globalThis.document) {
  const old = localStorage.getItem("todos"); // la clave que diste a persist()
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(todos, data); // sustituye los objetos anidados. En la 6.x, persist() los fusionaba
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(todos, gone);
      flush();
      if (saved.open) localStorage.removeItem("todos");
    } catch {}
  }
}
```

**Mejor en la 7.0, sin nada que cambiar:**

- `store` ocupa una quinta parte menos, y una página con componentes y plantillas un 9% menos. Con deshacer ocupa lo mismo que antes.
- Un error en un suscriptor ya no impide que se ejecuten los demás.
- Lo que cambia un clic se dibuja una vez, sin `batch()`.
- En React y Preact, `useJods(todos)` da los mismos objetos hasta que cambia algo que el componente lee. Así que un efecto con `[rows]` que cambia el estado ya no se ejecuta sin fin.
- Una página que el navegador traduce sigue cambiando. En la versión 6 sus textos se quedaban quietos desde ese momento.
- `rows.sort((a, b) => a.total - b.total)` funciona cuando `total` es un `computed()` en cada fila.
- `i18n(settings, { en, es: () => import("./es.json") })` carga un idioma cuando alguien lo pide, y los textos ya no están en el store. La forma anterior también funciona. Mira [Localización](./i18n).
- Deshacer quita solo lo que se hizo en esta página, no lo que vino de otras pestañas o personas.
- Dos pestañas pueden cambiar la misma lista en el mismo momento, y los dos cambios se quedan. En la versión 6 uno de ellos podía perderse. Cada objeto de una lista compartida necesita su propio id. Sin ids, un cambio escribe la lista entera, así que cada fila se queda una vez y gana la escritura posterior.

## Desde la versión 5 {#from-version-5}

Casi todo el código de la versión 5 funciona tal cual. `onUpdate()` sigue ahora solo lo que lee, la misma regla que `computed()` y `JodsElement`. Un callback que no lee nada sigue oyendo cada cambio. El cambio no da error: algunos callbacks simplemente se ejecutan menos veces.

Estos cambios llegaron con la 6.0. Lo que cambió en `jods/persist` y `jods/sync` ya no importa: [los dos son nuevos](#save-and-share).

| Cambio | Qué cambió en la 6.0 |
| --- | --- |
| 1. `onUpdate()` sigue solo lo que lee | En la 5.x oía cada escritura por debajo de una clave raíz que tomaba. Desde la 6.0 oye solo lo que lee. Sin error. Patrones abajo. |
| 2. `History` basado en cambios | Ya no hay copias completas ni `entries`. APIs eliminadas, métodos propios, un turno por paso de deshacer y reglas de `Date` in situ. Ver [abajo](#change-based-history). |
| 3. `diff` viene de `jods/diff` | Importa `diff` y `DiffResult` desde `jods/diff`, no desde `jods`. |
| 4. `jods/context` se elimina | Comparte estado con una prop, `ancestor()`, un store de módulo importado o `@lit/context`. Ver abajo. |

En la 5.x, un suscriptor que tomaba una lista o un objeto oía cada escritura por debajo de esa clave raíz. Desde la 6.0, oye solo los valores que leyó mientras se ejecutaba el callback.

Busca estos patrones. Los de seguimiento no dan error:

| Escribes | Qué cambió en la 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, o `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | El callback tomó la lista y leyó la fila más tarde. Una escritura en `s.rows[0].n` ya no lo ejecuta. Lee los valores que necesitas durante el callback: `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` que devuelve la lista sin leer sus elementos | `push()`, `sort()` y una escritura en una fila ya no cambian ese valor calculado. Lee los elementos, o lee `s.items.length` si eso es lo que necesitas. |
| `{ ...s.obj }` | Una escritura más adentro, como `s.obj.deep.x = 2`, ya no ejecuta el callback. Lee `s.obj.deep.x`, o usa `json(s.obj)`. |
| `Object.keys(s.map)` | Un valor nuevo de una clave que ya existía, como `s.map.a = 2`, ya no lo ejecuta. Añadir o quitar una clave sí. |
| `void outer.inner` | Una escritura dentro del store anidado, como `inner.v = 2`, ya no lo ejecuta. Lee `outer.inner.v`, o no leas nada si quieres cada cambio. |
| `entry.diff`, `history.entries`, `getEntries()` o `getCurrentIndex()` | Ya no existen. Usa `h.currentIndex` y `h.length`. Ver [abajo](#change-based-history). |

Importar `diff` o `DiffResult` desde la entrada principal `jods` falla. Impórtalos desde `jods/diff`.

Siguen oyendo cada cambio en lo que copian: un callback que no lee nada (`onUpdate(s, () => save())`), `json(s)` y `JSON.stringify(s.rows)`.

### `jods/context` se elimina {#jods-context-removed}

`provide` y `consume` de `jods/context` ya no existen. Elige una de estas opciones:

- El padre renderiza a los hijos: pasa el store como propiedad, `.tabs=${this.tabs}`.
- Marcado en HTML (`<x-tabs><x-tab>`): `const host = ancestor(this, XTabs); if (!host) throw new Error("...");`. Prefiere la clase del padre, no una etiqueta en string. En la 6.0, `ancestor()` también recorre los nodos `<slot>` asignados (`n.assignedSlot || n.parentNode || n.host`).
- Una copia por página: `import { cart } from "./stores"`.
- Interoperabilidad Lit con `context-request`: usa [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)).

Tabla completa de decisión: [¿Dónde debe vivir el estado?](./where-state-lives).

### `history()` basado en cambios {#change-based-history}

Desde la 6.0, `history()` guarda solo lo que cambió en cada paso, no una copia completa del store. Deshacer sigue siendo rápido en stores grandes. Ver [Deshacer y viajar en el tiempo](./time-travel-debugging).

**Eliminado de `History`:** ya no existen `entries`, `getEntries()` ni `getCurrentIndex()`. Usa las propiedades reactivas `currentIndex` y `length`: `${h.currentIndex} / ${h.length}`, y `h.travelTo(h.length)` para el último paso. `debug` se elimina de `HistoryOptions`. Los tipos exportados `HistoryEntry` e `IHistory` ya no existen.

**Métodos propios de la instancia:** `undo`, `redo`, `travelTo`, `flush`, `clear` y `destroy` son propiedades propias de la instancia. No puedes sobrescribir `undo()` en una subclase. Asignar `h.undo = ...` en una instancia sí funciona. Compón o envuelve una instancia de `History` cuando necesites tu propio comportamiento.

**Un turno = un paso de deshacer:** las escrituras de un turno síncrono de JavaScript se agrupan en un solo paso de deshacer, cerrado en un microtask. `h.canUndo` lee `true` enseguida tras una escritura. Los suscriptores como `onUpdate` o `render()` que siguen `h.canUndo` se ejecutan en ese microtask. Llama a `h.flush()` cuando necesites cerrar un paso de inmediato. Borrar o pegar empieza un paso nuevo, para que deshacer pueda recuperar el texto.

**Las mutaciones in situ de `Date` no se deshacen:** mutar un `Date` in situ (por ejemplo `task.due.setHours(9)`) no lo ve el store, así que no es un paso. A cambio, `undo()` devuelve el mismo objeto `Date`, como con un `Map`. Sustituye el `Date` para registrar un paso.

```js
import { task } from "./stores";

// Antes: el store no lo ve, así que no es un paso
task.due.setHours(9);

// Después: sustituye el Date para registrar un paso
const next = new Date(task.due);
next.setHours(9);
task.due = next;
```

**Igual que en la 5.x:** los métodos añadidos (`s.save = () => {}`) y los valores calculados se quedan. No crean pasos fantasma. Un valor calculado sustituido vuelve con `undo()`. El texto guardado que se convierte en un `Date` al cargar o hidratar no es un paso.

## Dentro de la versión 6 {#within-6}

Estos cambios pueden importar si vienes de la 6.0:

| Desde | Qué ha cambiado |
| --- | --- |
| Después de 6.0 | `jods/react` necesita React 18 o posterior. Usa `useSyncExternalStore` desde `"react"`. React 16.8 y 17 ya no están soportados. El `useJods(store, selector, isEqual)` opcional evita renders cuando el valor seleccionado no cambia. |
| Después de 6.0 | `onUpdate()` devuelve una función con `Symbol.dispose`, así que `using stop = onUpdate(store, …)` cancela la suscripción al salir del bloque. |
| Después de 6.0 | Sin selector, `useJods(store)` solo vuelve a renderizar cuando cambia un valor que el componente leyó. |
| 6.1 | `ancestor()` lanza un error cuando no hay un padre que coincida. Pasa `{ optional: true }` para obtener `null`. Prefiere `const { tabs } = ancestor(this, XTabs);`. |
| Después de 6.1 | Las lecturas anidadas en `useJods()` siguen la misma regla que `computed()` y `onUpdate()`. Leer `user.name` del valor que devuelve no vuelve a renderizar cuando cambia `user.age`. `useJods` de `jods/preact` sigue la misma regla, así que ya no se renderiza tras cada cambio del store. |

## Desde la versión 4 {#from-version-4}

Busca lo que usas:

| Usas | Qué ha cambiado |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, o lo mismo con `cart.subscribe()` | La función no recibe argumentos. Lee del store: `onUpdate(cart, () => show(cart.total))`. Para comparar con el estado anterior, mira [más abajo](#compare). |
| `cart.setState({ … })` | Ya no existe. Escribe las claves, `cart.note = "Gift"`, o varias con `Object.assign(cart, { … })`. Un turno ya es un paso de deshacer; en varios turnos usa `history(store, { throttleMs })`. Deja fuera las claves `computed()`: escribir una lanza un error. |
| `jods/remix` o `jods/react-router` | Ya no existen. Usa los loaders y las actions de tu framework, y un `store()` normal con `jods/react`: [qué usar ahora](./guides/remix-react-router#from-version-4). |
| `back()`, `forward()`, `canBack` o `canForward` de `history()` | Ya no existen. `undo()`, `redo()`, `canUndo` y `canRedo` hacen lo mismo. |
| La misma función pasada dos veces a `onUpdate()` | Ahora se ejecuta dos veces, y cada llamada devuelve su propia función para detenerla. Antes, la segunda llamada no añadía nada. |
| `key=${…}` en un elemento dentro de otro HTML | Con una clave nueva, jods crea ahora de nuevo ese elemento, así que el texto escrito en él desaparece. Antes era solo un atributo. Si necesitas el atributo, llámalo `data-key`. |
| `json(store)` en `render()` | El elemento sigue ahora al store y se renderiza tras cada cambio. [Qué hacer en su lugar](./guides/performance-best-practices) |
| Un store dentro de otro store | Lo que escucha al store exterior, como `history`, nota ahora también los cambios que haces a través del interior. |

TypeScript muestra los cuatro primeros como errores, pero no una función cuyo parámetro es opcional. En JavaScript, busca `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` y `canForward`.

:::warning Una función que solo pasa el estado a otra no lanza ningún error

`onUpdate(cart, state => localStorage.setItem("cart", JSON.stringify(state)))` guarda ahora la palabra `undefined` en lugar de los datos, sin ningún error. Escribe `JSON.stringify(json(cart))`, o usa [`persist`](./guides/save-and-share). En desarrollo, la consola nombra el fallo. Una función que lee `state.count` lanza un error cuando se ejecuta.

:::

### Comparar con el estado anterior {#compare}

Guarda el último `json()`:

```js
import { json, onUpdate } from "jods";
import { diff } from "jods/diff";

let before = json(cart);
onUpdate(cart, () => {
  const now = json(cart);
  console.log(diff(before, now));
  before = now;
});
```

**Mejor en la 5.0, sin cambiar nada:**

- Un objeto en dos sitios, como tras `list.selected = list.rows[0]`: un cambio en uno se ve en el otro, también en `json()`. En un store que se guarda o se comparte son dos objetos, así que [guarda el id](./faq#selected-item).
- `value=${…}` funciona en un `<textarea>` y en un `<select>`. En un `<select>` dentro de un formulario con `reset()`, usa [`?selected=`](./faq#forms) en las opciones.
- Un `onUpdate()` que solo lee un `computed()` se ejecuta solo cuando cambia su valor.
- Un getter en un store, `get total() { … }`, está siempre al día. Antes conservaba su primer valor. `json(cart)` tiene su valor, y `JSON.stringify(cart)` lo omite, como con `computed()`. En un objeto más adentro, como una fila, se convierte en un valor normal tras recargar o deshacer, y con `jods/live` desaparece, así que usa ahí una función.

## Dentro de la versión 4 {#within-4}

Estos cambios pequeños pueden importar si vienes de una 4.x anterior:

| Desde | Qué ha cambiado |
| --- | --- |
| 4.1 | `render()` recibe el elemento como argumento. Si el tuyo tiene un parámetro opcional propio, como `render(force = false)`, lee ese valor desde `this`. |
| 4.3 | `@submit` en `jods/html` ya no recarga la página, salvo que el formulario tenga un `action` o un `method`. Para volver a recargar, escribe `action=""`. |
| 4.4 | `static styles` es ahora el CSS del shadow root. Si el tuyo significa otra cosa, cámbiale el nombre. |
| 4.6 | En `jods/history`, `undo()`, `redo()`, `canUndo` y `canRedo` sustituyen a `back()`, `forward()`, `canBack` y `canForward`. Los nombres antiguos funcionaron hasta la versión 5. |
| 4.6 | `onrender()` se ejecuta después de cada render. Si tu componente ya tiene un método o una prop con ese nombre, cámbialo. |
| 4.7 | En `jods/history`, lo que alguien escribe en un campo es un solo paso, no uno por letra. `throttleMs` funciona como antes. Para un paso por letra, llama a `flush()` después de cada escritura. |
| 4.8 | `diff()` devuelve `{ __old, __new }` cuando una lista se convierte en un objeto, o un objeto en una lista. Antes enumeraba las claves de los dos. |
| 4.9 | Con `moduleResolution: node10`, ya no funciona importar un tipo desde un archivo dentro de `dist`, como `jods/dist/element/index`. Impórtalo desde `jods/element`. |
| 4.9.1 | En TypeScript, dos casos raros ya no compilan: una interfaz que extiende un elemento y otro tipo con `remove(this: …)`, y una prueba de tipos que compara también el `this` de `remove`. |
| 4.10 | `aria-expanded=${false}` en `jods/html` y `jods/h` escribe `aria-expanded="false"`, y `true` escribe `"true"`. Antes, `false` quitaba el atributo. Un CSS como `[aria-expanded]` ahora necesita el valor: `[aria-expanded="true"]`. Vale para todos los atributos `aria-`. `aria-current=${here && "page"}` ahora también escribe `"false"`. Para quitarlo, escribe `here ? "page" : null`. |

**Mejor en la 4.9, sin cambiar nada:**

- El paquete tiene 41 archivos de tipos en vez de 263. Los tipos son los mismos.
- `batch()` es más rápido, y también cada escritura posterior al primer `batch()`.

## Desde la versión 3 {#from-version-3}

**¿Usabas `sync` con `sensitiveKeys`, `allowPaths` o `validateSchema`?** Antes de la versión 4 se ignoraban, así que es posible que se enviaran claves privadas. Si había una contraseña o un token en ese store, cámbialo. [Detalles](https://github.com/clamstew/jods/issues/340)

Haz las partes de la versión 4 de arriba, y busca lo que usas:

| Usas | Qué ha cambiado |
| --- | --- |
| `jods/zod` | Ahora sí valida los datos en módulos ES, así que puede rechazar datos que antes pasaban. Zod debe estar instalado. |
| `JodsElement` con un `signal` propio | Cámbiale el nombre. `this.signal` es ahora un `AbortSignal` que termina cuando el elemento sale de la página. |
| Tus propios elementos en una plantilla de `jods/html` | Reciben sus props antes de que se ejecute `connectedCallback()`, no después. |
| `isBatchActive` desde `jods` | Impórtalo desde `jods/batch`. |
| Un nombre como último argumento de `batch()` o `beginBatch()` | Quítalo. No hacía nada. |

Algunas funciones internas ya no se exportan. El [registro de cambios](https://github.com/clamstew/jods/blob/main/CHANGELOG.md) (en inglés) las enumera, junto con todo lo demás.

## Desde la versión 2 {#from-version-2}

Sigue los pasos de la versión 3 e importa `batch` desde `jods/batch`. Ya no es un método del store.

```js
// Antes
cart.batch(() => {
  cart.items = [];
  cart.coupon = "";
});

// Ahora
import { batch } from "jods/batch";

batch(() => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` y `cart.commitBatch()` pasan a ser `beginBatch()` y `commitBatch()`, desde el mismo sitio. En 7.0, `batch()` y `beginBatch()` no toman un store.

## Desde la versión 1 {#from-version-1}

`history` se movió a `jods/history`. Consulta [la página antigua sobre la versión 2](./migration-2.0.md) y después sigue los pasos anteriores.
