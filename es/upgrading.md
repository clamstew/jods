# Actualizar a la versión 6

> Qué cambiar al pasar una aplicación a jods 6

```bash
npm install jods@6
```

Casi todo el código de la versión 5 funciona tal cual. `onUpdate()` y `subscribe()` siguen ahora solo lo que leen, la misma regla que `computed()` y `JodsElement`. Un callback que no lee nada sigue oyendo cada cambio. El cambio no da error: algunos callbacks simplemente se ejecutan menos veces.

## Desde la versión 5 {#from-version-5}

Estos seis cambios son lo que es la 6.0 cuando vienes de la 5.x (incluida la 5.2.1):

| Cambio | Qué cambió en la 6.0 |
| --- | --- |
| 1. `onUpdate()` y `subscribe()` siguen solo lo que leen | En la 5.x oían cada escritura por debajo de una clave raíz que tomaban. Desde la 6.0 oyen solo lo que leen. Sin error. Patrones abajo. |
| 2. Un elemento eliminado se queda eliminado en `jods/sync` | Un cambio dentro de un elemento que no está se omite, así que gana la eliminación. Llena primero un par vacío con el estado completo. |
| 3. Los filtros de datos privados son un import | Las opciones antiguas lanzan un error. Importa `filter` o `protect`. Tabla abajo. |
| 4. `History` basado en cambios | Ya no hay copias completas ni `entries`. APIs eliminadas, métodos propios, un turno por paso de deshacer y reglas de `Date` in situ. Ver [Cambio 4](#change-based-history). |
| 5. `diff` viene de `jods/diff` | Importa `diff` y `DiffResult` desde `jods/diff`, no desde `jods`. |
| 6. `jods/context` se elimina | Comparte estado con una prop, `ancestor()`, un store de módulo importado o `@lit/context`. Ver abajo. |

En la 5.x, un suscriptor que tomaba una lista o un objeto oía cada escritura por debajo de esa clave raíz. Desde la 6.0, oye solo los valores que leyó mientras se ejecutaba el callback.

Busca estos patrones. Los de seguimiento no dan error:

| Escribes | Qué cambió en la 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, o `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | El callback tomó la lista y leyó la fila más tarde. Una escritura en `s.rows[0].n` ya no lo ejecuta. Lee los valores que necesitas durante el callback: `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` que devuelve la lista sin leer sus elementos | `push()`, `sort()` y una escritura en una fila ya no cambian ese valor calculado. Lee los elementos, o lee `s.items.length` si eso es lo que necesitas. |
| `{ ...s.obj }` | Una escritura más adentro, como `s.obj.deep.x = 2`, ya no ejecuta el callback. Lee `s.obj.deep.x`, o usa `json(s.obj)`. |
| `Object.keys(s.map)` | Un valor nuevo de una clave que ya existía, como `s.map.a = 2`, ya no lo ejecuta. Añadir o quitar una clave sí. |
| `void outer.inner` | Una escritura dentro del store anidado, como `inner.v = 2`, ya no lo ejecuta. Lee `outer.inner.v`, o no leas nada si quieres cada cambio. |
| `entry.diff`, `history.entries`, `getEntries()` o `getCurrentIndex()` | Ya no existen. Usa `h.currentIndex` y `h.length`. Ver [Cambio 4](#change-based-history). |

Importar `diff` o `DiffResult` desde la entrada principal `jods` falla. Impórtalos desde `jods/diff`.

Siguen oyendo cada cambio en lo que copian: un callback que no lee nada (`onUpdate(s, () => save())`), `json(s)`, `JSON.stringify(s.rows)` y `s.getState()`.

En `jods/sync`, si un lado elimina un objeto mientras otro cambia algo dentro, gana la eliminación (cambio 2). Un cambio dentro de un objeto que no está se omite, así que nadie recibe medio elemento. Un cliente que empieza vacío debe recibir primero el estado completo: envíaselo como `changes` sin marcadores, o llama a `patch(store, state)` antes de `sync()`. Ver [Qué garantiza sync](https://jods.run/es/sync/api-reference.md#guarantees).

Estas llamadas lanzan un error. El error nombra el import:

| Escribes | Qué cambió en la 6.0 |
| --- | --- |
| `persist(storage, user, { denyList: ["password"] })`, o `allowList`, `sensitiveKeys`, `persistenceFilter` | Importa `filter` desde `jods/persist/filter`. Escribe `{ filter: filter({ denyList: ["password"] }) }`. La opción antigua lanza un error, y no se guarda nada. |
| `user[NEVER_PERSIST] = ["password"]` | Pasa también `{ filter: filter() }`. Sin eso, `persist()` lanza un error y no guarda nada. |
| `sync(socket, user, { sensitiveKeys: ["token"] })`, o `allowKeys`, `allowPaths` | Importa `protect` desde `jods/sync/protect`. Escribe `{ protect: protect({ sensitiveKeys: ["token"] }) }`. La opción antigua lanza un error, y no se envía nada. |

La comprobación de `__proto__`, `constructor` y `prototype` sigue en `jods/persist` y `jods/sync`.

### `jods/context` se elimina {#jods-context-removed}

`provide` y `consume` de `jods/context` ya no existen. Elige una de estas opciones:

- El padre renderiza a los hijos: pasa el store como propiedad, `.tabs=${this.tabs}`.
- Marcado en HTML (`<x-tabs><x-tab>`): `const host = ancestor(this, XTabs); if (!host) throw new Error("...");`. Prefiere la clase del padre, no una etiqueta en string. En la 6.0, `ancestor()` también recorre los nodos `<slot>` asignados (`n.assignedSlot || n.parentNode || n.host`).
- Una copia por página: `import { cart } from "./stores"`.
- Interoperabilidad Lit con `context-request`: usa [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)).

Tabla completa de decisión: [¿Dónde debe vivir el estado?](https://jods.run/es/where-state-lives.md).

### `history()` basado en cambios {#change-based-history}

Desde la 6.0, `history()` guarda solo lo que cambió en cada paso, no una copia completa del store. Deshacer sigue siendo rápido en stores grandes. Ver [Deshacer y viajar en el tiempo](https://jods.run/es/time-travel-debugging.md).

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
| Después de 6.0 | `subscribe()` y `onUpdate()` devuelven una función con `Symbol.dispose`, así que `using stop = store.subscribe(...)` cancela la suscripción al salir del bloque. |
| Después de 6.0 | Sin selector, `useJods(store)` solo vuelve a renderizar cuando cambia un valor que el componente leyó. |
| 6.1 | `ancestor()` lanza un error cuando no hay un padre que coincida. Pasa `{ optional: true }` para obtener `null`. Prefiere `const { tabs } = ancestor(this, XTabs);`. |
| Después de 6.1 | Las lecturas anidadas en `useJods()` siguen la misma regla que `computed()` y `onUpdate()`. Leer `user.name` del valor que devuelve no vuelve a renderizar cuando cambia `user.age`. `useJods` de `jods/preact` sigue la misma regla, así que ya no se renderiza tras cada cambio del store. |
| 6.2 | Los datos guardados que tu app no puede usar se conservan siempre, no solo la primera vez. Una copia posterior va a `<key>.backup2`, y `clearPersisted()` borra las dos. Si tu app tiene una clave propia con ese nombre, renómbrala. |

## Desde la versión 4 {#from-version-4}

Busca lo que usas:

| Usas | Qué ha cambiado |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, o lo mismo con `cart.subscribe()` | La función no recibe argumentos. Lee del store: `onUpdate(cart, () => show(cart.total))`. Para comparar con el estado anterior, mira [más abajo](#compare). |
| `cart.setState({ … })` | Ya no existe. Escribe las claves, `cart.note = "Gift"`, o varias con `Object.assign(cart, { … })`. Para una sola ejecución de `onUpdate()`, ponlo dentro de [`batch()`](https://jods.run/es/batch.md). Un turno ya es un paso de deshacer; en varios turnos usa `history(store, { throttleMs })`. Deja fuera las claves `computed()`: escribir una lanza un error. |
| `jods/remix` o `jods/react-router` | Ya no existen. Usa los loaders y las actions de tu framework, y un `store()` normal con `jods/react`: [qué usar ahora](https://jods.run/es/guides/remix-react-router.md#from-version-4). |
| `back()`, `forward()`, `canBack` o `canForward` de `history()` | Ya no existen. `undo()`, `redo()`, `canUndo` y `canRedo` hacen lo mismo. |
| La misma función pasada dos veces a `onUpdate()` o `subscribe()` | Ahora se ejecuta dos veces, y cada llamada devuelve su propia función para detenerla. Antes, la segunda llamada no añadía nada. |
| `key=${…}` en un elemento dentro de otro HTML | Con una clave nueva, jods crea ahora de nuevo ese elemento, así que el texto escrito en él desaparece. Antes era solo un atributo. Si necesitas el atributo, llámalo `data-key`. |
| `json(store)` o `store.getState()` en `render()` | El elemento sigue ahora al store y se renderiza tras cada cambio. [Qué hacer en su lugar](https://jods.run/es/guides/performance-best-practices.md) |
| Un store dentro de otro store | Lo que escucha al store exterior, como `history` y `jods/persist/local`, nota ahora también los cambios que haces a través del interior. |

TypeScript muestra los cuatro primeros como errores, pero no una función cuyo parámetro es opcional. En JavaScript, busca `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` y `canForward`.

:::warning Una función que solo pasa el estado a otra no lanza ningún error

`cart.subscribe(state => localStorage.setItem("cart", JSON.stringify(state)))` guarda ahora la palabra `undefined` en lugar de los datos, sin ningún error. Escribe `JSON.stringify(json(cart))`, o usa [`persist`](https://jods.run/es/state-persistence.md). En desarrollo, la consola nombra el fallo. Una función que lee `state.count` lanza un error cuando se ejecuta.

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

- Un objeto en dos sitios, como tras `list.selected = list.rows[0]`: un cambio en uno se ve en el otro, también en `json()`, `persist` y `sync`. Tras recargar o deshacer siguen siendo dos objetos, así que [guarda el id](https://jods.run/es/faq.md#selected-item).
- `value=${…}` funciona en un `<textarea>` y en un `<select>`. En un `<select>` dentro de un formulario con `reset()`, usa [`?selected=`](https://jods.run/es/faq.md#forms) en las opciones.
- Un `onUpdate()` que solo lee un `computed()` se ejecuta solo cuando cambia su valor.
- Un getter en un store, `get total() { … }`, está siempre al día. Antes conservaba su primer valor. `json(cart)` tiene su valor, y `JSON.stringify(cart)` lo omite, como con `computed()`. En un objeto más adentro, como una fila, se convierte en un valor normal tras recargar o deshacer, así que usa ahí una función.

## Dentro de la versión 4 {#within-4}

Estos cambios pequeños pueden importar si vienes de una 4.x anterior:

| Desde | Qué ha cambiado |
| --- | --- |
| 4.1 | `render()` recibe el elemento como argumento. Si el tuyo tiene un parámetro opcional propio, como `render(force = false)`, lee ese valor desde `this`. |
| 4.3 | `@submit` en `jods/html` ya no recarga la página, salvo que el formulario tenga un `action` o un `method`. Para volver a recargar, escribe `action=""`. |
| 4.4 | `static styles` es ahora el CSS del shadow root. Si el tuyo significa otra cosa, cámbiale el nombre. |
| 4.6 | En `jods/history`, `undo()`, `redo()`, `canUndo` y `canRedo` sustituyen a `back()`, `forward()`, `canBack` y `canForward`. Los nombres antiguos funcionaron hasta la versión 5. |
| 4.6 | `onrender()` se ejecuta después de cada render. Si tu componente ya tiene un método o una prop con ese nombre, cámbialo. |
| 4.6 | En `jods/sync`, los mensajes y `patch()` ya no pueden cambiar la longitud de una lista. Para vaciarla, escribe `list: []`. |
| 4.7 | En `jods/history`, lo que alguien escribe en un campo es un solo paso, no uno por letra. `throttleMs` funciona como antes. Para un paso por letra, llama a `flush()` después de cada escritura. |
| 4.8 | `diff()` devuelve `{ __old, __new }` cuando una lista se convierte en un objeto, o un objeto en una lista. Antes enumeraba las claves de los dos. |
| 4.8 | En `jods/sync`, `sync(new BroadcastChannel("board"), board)` también envía cambios. Antes solo los recibía. Si es lo que quieres, pon `receiveOnly: true`. |
| 4.9 | Con `jods/persist/session` y `jods/persist/indexeddb`, el primer guardado que falla sale en la consola, y también los datos guardados que no se pueden cargar. Antes no decían nada. Para tratarlo tú, usa [`onError`](https://jods.run/es/state-persistence.md#error-handling). |
| 4.9 | Con `jods/persist/local`, guardar tarda más cuando otra pestaña acaba de cambiar la misma lista. En una medición: 11 ms en vez de 1,3 con 1.000 elementos, y 150 ms en vez de 13 con 10.000. |
| 4.9 | Con `moduleResolution: node10`, ya no funciona importar un tipo desde un archivo dentro de `dist`, como `jods/dist/element/index`. Impórtalo desde `jods/element`. |
| 4.9.1 | Un store guardado con `jods/persist/session` o `jods/persist/indexeddb` sigue en memoria hasta que llamas a la función que devuelve `persist()`: unos 8 kB si es pequeño. Solo importa si tu aplicación crea muchos stores así. En TypeScript, dos casos raros ya no compilan: una interfaz que extiende un elemento y otro tipo con `remove(this: …)`, y una prueba de tipos que compara también el `this` de `remove`. |
| 4.10 | `aria-expanded=${false}` en `jods/html` y `jods/h` escribe `aria-expanded="false"`, y `true` escribe `"true"`. Antes, `false` quitaba el atributo. Un CSS como `[aria-expanded]` ahora necesita el valor: `[aria-expanded="true"]`. Vale para todos los atributos `aria-`: `aria-current=${here && "page"}` ahora también escribe `"false"`. Para quitarlo, escribe `here ? "page" : null`. |
| 4.10 | En React, `usePersist()` dice `isLoading: true` también en el servidor. Por eso, con `if (isLoading) return <p>Cargando…</p>`, el HTML del servidor es ese texto, y no tus valores iniciales. |

**Mejor en la 4.9, sin cambiar nada:**

- Con `jods/persist/local`, dos pestañas pueden cambiar elementos distintos de una misma lista, y los dos cambios se quedan. Todavía se puede perder un cambio si las dos cambian el mismo elemento o añaden uno, si una añade, quita o mueve un elemento delante del que cambia la otra, o si las dos guardan en el mismo momento. [Detalles](https://jods.run/es/state-persistence.md#two-tabs-with-jodspersistlocal)
- En desarrollo, `persist(storage, [a, b], { key })` avisa cuando dos de sus stores tienen [la misma clave](https://jods.run/es/state-persistence.md#multiple-stores) con valores distintos. Solo se guarda uno de los dos.
- El paquete tiene 41 archivos de tipos en vez de 263. Los tipos son los mismos.
- Desde la 4.9.1, una página que se vuelve a mostrar tras el botón Atrás toma lo que guardó la página siguiente, también con `jods/persist/session`, `jods/persist/indexeddb` y el `jods/persist` completo. Desde la 6.2.8, esas tres miran otra vez 200 ms después, así que un Atrás en unos 100 ms tras un cambio sigue viendo ese guardado. En `jods/persist/session` un cambio que no se guardó antes de salir de la página todavía puede sustituirlo. Un cambio escrito durante esos 200 ms espera a esa mirada, y luego se guarda. Desde la 6.3.1, salir durante esos 200 ms mira primero, y luego guarda, y un cambio posterior de la misma clave se queda. Parar y luego borrar el almacenamiento no vuelve a escribir los datos. Un guardado después de parar todavía llega, salvo que se haya borrado una clave que estaba guardada. [Detalles](https://jods.run/es/state-persistence.md#what-is-saved). `batch()` es más rápido, y también cada escritura posterior al primer `batch()`.

## Desde la versión 3 {#from-version-3}

**¿Usabas `sync` con `sensitiveKeys`, `allowPaths` o `validateSchema`?** Antes de la versión 4 se ignoraban, así que es posible que se enviaran claves privadas. Si había una contraseña o un token en ese store, cámbialo. [Detalles](https://github.com/clamstew/jods/issues/340)

Haz las partes de la versión 4 de arriba, y busca lo que usas:

| Usas | Qué ha cambiado |
| --- | --- |
| `persist` | No se guarda nada hasta que la aplicación cambia el store. La primera carga ya no escribe los valores por defecto. |
| `persist` con almacenamiento asíncrono | Lo que la aplicación escribe durante la carga se combina con el valor guardado. Si muestras valores provisionales, haz antes `await persist()`. |
| `persist` con `allowList`, `denyList`, `sensitiveKeys` o `persistenceFilter` | También se aplican dentro de los arrays. Un filtro que enumera las claves que conserva debe comprobar también `path`. |
| `createAPIStorage`, `createEncryptedStorage`, `createFallbackStorage` | Una lectura que falla lanza un error y ya no devuelve `null`. `persist()` pasa el error a `onError`. |
| `jods/zod` | Ahora sí valida los datos en módulos ES, así que puede rechazar datos que antes pasaban. Zod debe estar instalado. |
| `JodsElement` con un `signal` propio | Cámbiale el nombre. `this.signal` es ahora un `AbortSignal` que termina cuando el elemento sale de la página. |
| Tus propios elementos en una plantilla de `jods/html` | Reciben sus props antes de que se ejecute `connectedCallback()`, no después. |
| `sync` con `throttleMs` | Ahora funciona. Antes se ignoraba. |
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

batch(cart, () => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` y `cart.commitBatch()` pasan a ser `beginBatch(cart)` y `commitBatch()`, desde el mismo sitio.

## Desde la versión 1 {#from-version-1}

`history`, `persist` y `sync` se movieron a `jods/history`, `jods/persist` y `jods/sync`. Consulta [la página antigua sobre la versión 2](https://jods.run/es/migration-2.0.md) y después sigue los pasos anteriores.
