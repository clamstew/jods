---
sidebar_position: 2
---

# 📚 🐿️ 🦆 Referencia de la API

jods proporciona una API pequeña pero potente para la gestión de estado.

## 🧰 Funciones principales

### 📦 `store(initialState)`

Crea un store reactivo con el estado inicial proporcionado.

**Parámetros:**

| Nombre         | Tipo     | Descripción                          |
| -------------- | -------- | ------------------------------------ |
| `initialState` | `Object` | Objeto de estado inicial del store   |

**Devuelve:** Un objeto store reactivo que se puede modificar directamente

**Ejemplo:**

```js
import { store } from "jods";

const counter = store({ count: 0 });
console.log(counter.count); // 0

counter.count = 1; // Actualiza el store
console.log(counter.count); // 1
```

### 📷 `json(store)`

Devuelve una instantánea JSON plana del store, evaluando todas las propiedades calculadas. Las claves eliminadas se omiten, incluidas aquellas cuya señal sigue en tombstone para el rebind de suscriptores. Los tombstones `__del` inactivos se podan cuando ningún suscriptor sigue reteniendo la clave (también tras un unsubscribe), así que la rotación de claves dinámicas se mantiene acotada.

Las instantáneas se **almacenan en caché** y usan **compartición estructural**: tras una escritura, los objetos anidados sin cambios conservan la misma identidad que en la instantánea anterior, y llamadas repetidas a `json(store)` sin escrituras devuelven el mismo objeto raíz. Los stores con `computed()` reevalúan esas propiedades en cada llamada, incluso cuando solo cambió un store externo, y siguen devolviendo el mismo objeto raíz cuando los valores calculados no cambian. Trata las instantáneas como de solo lectura. Mutar un subárbol compartido puede afectar a instantáneas posteriores.

**Parámetros:**

| Nombre  | Tipo     | Descripción                              |
| ------- | -------- | ---------------------------------------- |
| `store` | `Object` | Un store de jods creado con `store()`    |

**Devuelve:** Un objeto JavaScript plano que contiene el estado del store

**Ejemplo:**

```js
import { store, json, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  meta: { role: "squirrel" },
});

// Añadir una propiedad calculada
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Obtener una instantánea JSON
const snapshot = json(user);
console.log(snapshot);
// { firstName: 'Pip', lastName: 'Hazel', meta: { role: 'squirrel' }, fullName: 'Pip Hazel' }

user.firstName = "Michael";
const next = json(user);
// next.meta === snapshot.meta (subárbol sin cambios reutilizado)
```

### 👂 `onUpdate(store, callback)`

Registra una función de callback que se dispara cada vez que el store cambia.

`onUpdate` es un envoltorio fino alrededor de `store.subscribe()`. El callback recibe instantáneas `(newState, oldState)`. Las claves `computed()` de primer nivel en esas instantáneas son **valores evaluados**, igual que las lecturas directas del proxy como `store.total`. Las claves `computed()` anidadas no se recorren en las instantáneas de `onUpdate`; usa `json(store)` cuando necesites valores calculados anidados evaluados. Las propiedades que son funciones planas se dejan como funciones y no se invocan. `getState()` sigue siendo en bruto y puede seguir conteniendo funciones envoltorio de computed.

**Parámetros:**

| Nombre     | Tipo       | Descripción                                                                      |
| ---------- | ---------- | -------------------------------------------------------------------------------- |
| `store`    | `Object`   | Un store de jods creado con `store()`                                            |
| `callback` | `Function` | Función llamada cuando cambia el estado del store, con el estado nuevo y el anterior |

**Devuelve:** Función de cancelación de suscripción que se puede llamar para dejar de escuchar actualizaciones

**Seguimiento de dependencias:** La evaluación de la instantánea no suscribe el callback. jods rastrea las propiedades que el callback lee en el **proxy vivo del store**. Leer `newState.total` usa el valor evaluado de la instantánea, pero no se suscribe a stores externos de los que depende el computed. Un `onUpdate(analytics, () => ...)` vacío que nunca lee `analytics.total` en el proxy no se disparará cuando cambien esos stores externos. Para reaccionar a actualizaciones computed entre stores, lee el computed en el proxy dentro del callback (`analytics.total`).

**Advertencia de `prev` con stores externos:** `prev` es la última instantánea entregada a este callback. Si el callback no lee el computed en el proxy, las escrituras en stores externos no lo notifican. Tras una escritura posterior en el propio store, `prev.total` es el valor de esa última instantánea entregada. No incluye las actualizaciones intermedias de stores externos.

**Ejemplo:**

```js
import { store, onUpdate, diff } from "jods";

const counter = store({ count: 0 });

// Suscribirse a los cambios con acceso al estado nuevo y al anterior
const unsubscribe = onUpdate(counter, (newState, oldState) => {
  console.log("Cambio de", oldState.count, "a", newState.count);

  // Puedes usar diff directamente para seguir los cambios
  const changes = diff(oldState, newState);
  console.log("Cambios:", changes);
});

counter.count = 1; // Registra los cambios y la información del diff

// Para dejar de escuchar actualizaciones
unsubscribe();
```

```js
import { store, computed, onUpdate } from "jods";

const orders = store({ subtotal: 200 });
const analytics = store({ total: 0 });
analytics.total = computed(() => orders.subtotal * 1.1);

onUpdate(analytics, (snap) => {
  console.log(snap.total); // 220, no el envoltorio computed en bruto
});

// Las escrituras en stores externos notifican este callback porque lee el proxy:
onUpdate(analytics, () => {
  console.log(analytics.total);
});
```

### 🧮 `computed(fn)`

Crea una propiedad calculada que se actualiza automáticamente cuando cambian sus dependencias. Cuando `computed()` forma parte del objeto pasado a `store()`, TypeScript infiere esa clave como una propiedad requerida de solo lectura del tipo de retorno calculado (`number`, `string`, y así sucesivamente). Escrituras como `store.doubled = 5` son un error en tiempo de compilación.

**Parámetros:**

| Nombre | Tipo       | Descripción                                                   |
| ------ | ---------- | ------------------------------------------------------------- |
| `fn`   | `Function` | Función que calcula un valor a partir de propiedades del store |

**Devuelve:** Un marcador que define una propiedad en el store. El valor calculado se accede directamente como propiedad (p. ej., `store.computedProperty`), no como llamada a función.

**👀 Importante:** Las propiedades calculadas son **de solo lectura** por diseño. Intentar asignar un valor directamente a una propiedad calculada lanzará un error. `setState` omite las claves `computed()` de solo lectura y, en builds de desarrollo, advierte cuando una actualización parcial apunta a una de ellas. Para actualizar un valor calculado, debes modificar las propiedades de origen de las que depende.

**Ejemplo:**

```js
import { store, computed } from "jods";

const prices = store({
  items: [10, 20, 30],
});

// Añadir una propiedad calculada
prices.total = computed(() =>
  prices.items.reduce((sum, price) => sum + price, 0)
);

console.log(prices.total); // 60

// Actualizar los ítems
prices.items.push(40);
console.log(prices.total); // 100

// Esto lanzaría un error:
// prices.total = 200; // Error: Attempted to set non-settable computed property
```

### 🔍 `diff(oldState, newState)`

Genera un objeto de diferencia detallado que muestra los cambios entre dos estados.

**Parámetros:**

| Nombre     | Tipo     | Descripción                   |
| ---------- | -------- | ----------------------------- |
| `oldState` | `Object` | Estado anterior a comparar    |
| `newState` | `Object` | Estado actual a comparar      |

**Devuelve:** Un objeto que detalla las diferencias entre los estados, o `undefined` cuando las entradas son profundamente iguales.

`diff()` recorre los ciclos con seguimiento de ancestros, así que una propiedad circular se informa como `{ __circular: true }` bajo cualquier nombre de clave. Las referencias compartidas no cíclicas (el mismo objeto bajo dos claves hermanas) se comparan en cada ruta.

**Ejemplo:**

```js
import { store, diff } from "jods";

const before = store({ name: "Pip", age: 30 });
const after = store({ name: "Pip", age: 31 });

const changes = diff(before, after);
console.log(changes);
// { age: { __old: 30, __new: 31 } }
```

### 🕰️ `history(store, options?)` (`jods/history`)

Crea un rastreador de historial con capacidades de viaje en el tiempo para un store. Impórtalo desde la entrada independiente `jods/history`. La grabación está **activa por defecto** (`active: true`); pasa `{ active: false }` para desactivarla.

**Parámetros:**

| Nombre               | Tipo      | Descripción                                              |
| -------------------- | --------- | -------------------------------------------------------- |
| `store`              | `Object`  | Un store de jods creado con `store()`                    |
| `options`            | `Object`  | Opciones de configuración opcionales                     |
| `options.maxEntries` | `number`  | Número máximo de entradas de historial a conservar (por defecto: 50) |
| `options.active`     | `boolean` | Si se registran los cambios (por defecto: `true`)        |
| `options.throttleMs` | `number`  | Agrupa mutaciones rápidas en una entrada por ventana (`<= 0`, omitido o no finito registra de inmediato) |
| `options.debug`      | `boolean` | Registros extra de depuración del historial (por defecto: `false`) |

Cuando `throttleMs > 0`, las mutaciones dentro de la ventana comparten una entrada final que se compara con la última instantánea registrada. `back()`, `forward()`, `travelTo()` y `clear()` vacían primero una ventana pendiente. `destroy()` descarta cualquier temporizador pendiente para que no pueda escribir más tarde. Llama a `flush()` para terminar un paso antes, por ejemplo cuando un campo de texto pierde el foco.

El historial registra escrituras anidadas in situ y mutadores de arrays (`push`, `splice`, `pop` y similares) como entradas propias. Usa `batch()` para agrupar varias de esas mutaciones en un solo paso de historial.

**Devuelve:** Un controlador `IHistory<T>`:

- ⏮️ `back()`: Retroceder un paso (sin efecto al inicio)
- ⏭️ `forward()`: Avanzar un paso (sin efecto al final)
- 🔢 `travelTo(index)`: Saltar a un índice concreto
- 📜 `getEntries()` / `entries`: Entradas del historial (`{ state, timestamp, diff? }`). Ambos devuelven el array en vivo, no una instantánea
- 📍 `getCurrentIndex()` / `currentIndex`: Índice actual en la lista de entradas
- ↩️ `canBack`: Verdadero cuando `back()` puede moverse
- ↪️ `canForward`: Verdadero cuando `forward()` puede moverse
- ✅ `flush()`: Termina el paso actual ya, si `throttleMs` está esperando
- 🧹 `clear()`: Reiniciar el historial al estado actual
- 🗑️ `destroy()`: Cancelar la suscripción y liberar recursos

`canBack`, `canForward`, `currentIndex` y `entries` son reactivos. `JodsElement.render()`, `computed()` y `onUpdate()` se vuelven a ejecutar cuando esos valores cambian. Los suscriptores del mismo store ven el nuevo `currentIndex`, `canBack` y `entries` en la escritura que los registra.

**Ejemplo:**

```js
import { store, json } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter, { throttleMs: 50 });

counter.count = 1;
counter.count = 2;
counter.count = 3;
// Tras 50 ms: instantánea inicial + una entrada con count 3

counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

counterHistory.forward();
console.log(json(counter)); // { count: 3 }
```

Para más detalles sobre la depuración con viaje en el tiempo, consulta la página [Depuración con viaje en el tiempo](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`)

Ejecuta una función que realiza varias actualizaciones del store, tratándolas como una única actualización atómica. Los suscriptores se notifican una sola vez cuando todos los cambios han terminado. Impórtalo desde `jods/batch`.

**Parámetros:**

| Nombre      | Tipo       | Descripción                                        |
| ----------- | ---------- | -------------------------------------------------- |
| `store`     | `Store`    | Store cuyas escrituras deben coalescerse           |
| `fn`        | `Function` | Función que contiene varias actualizaciones del store |

**Devuelve:** El valor de retorno de la función proporcionada

`batch()` y `beginBatch()` lanzan un `TypeError` (`batch expects a jods store root`) cuando el primer argumento no es una raíz de store de `store()`.

**Ejemplo:**

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({
  firstName: "John",
  lastName: "Doe",
  isActive: false,
});

batch(user, () => {
  user.firstName = "Jane";
  user.lastName = "Smith";
  user.isActive = true;
});
```

Para más detalles sobre las operaciones por lotes, consulta la página [Actualizaciones por lotes](/batch).

### 🔋 `beginBatch(store)` y `commitBatch()` (`jods/batch`)

Funciones de control manual para iniciar y confirmar operaciones por lotes.

**Ejemplo:**

```js
import { store } from "jods";
import { beginBatch, commitBatch } from "jods/batch";

const cart = store({ items: [], total: 0 });

beginBatch(cart);

cart.items.push({ id: 1, name: "Widget", price: 10 });
cart.items.push({ id: 2, name: "Gadget", price: 20 });
cart.total = 30;

commitBatch();
```

### 💾 `persist(storage, store, options?)` (`jods/persist`)

Persiste instantáneas del store y **guarda automáticamente en las escrituras del proxy** después de la carga inicial. Impórtalo desde la entrada independiente `jods/persist`. Los adaptadores de almacenamiento viven en `jods/persist/adapters` (`localStorage` / `sessionStorage` de forma directa, más `createIndexedDBStorage`, `createFallbackStorage`, `createAPIStorage`, …). Los helpers ligeros viven en `jods/persist/local`, `jods/persist/session` y `jods/persist/indexeddb`. El REST/CRUD general sigue haciéndose con `fetch`.

**Parámetros:**

| Nombre                   | Tipo                   | Descripción                                                                 |
| ------------------------ | ---------------------- | --------------------------------------------------------------------------- |
| `storage`                | `Storage`              | Mecanismo de almacenamiento (localStorage, sessionStorage o personalizado)  |
| `store`                  | `Object` or `Object[]` | Un store o un array de stores a persistir                                   |
| `options`                | `Object`               | Opciones de configuración opcionales                                        |
| `options.key`            | `string`               | Clave a usar en el almacenamiento (por defecto: `"jods"`)                   |
| `options.version`        | `string` or `number`   | Versión del esquema para migraciones                                        |
| `options.migrate`        | `Function`             | Función de migración `(oldState) => newState` (lee la versión anterior de `oldState.version`) |
| `options.partial`        | `Function`             | Seleccionar un subconjunto a persistir: `(state) => Partial<State>`         |
| `options.allowList`      | `string[]`             | Si se proporciona, solo se persisten estas claves                           |
| `options.denyList`       | `string[]`             | Claves a excluir de la persistencia                                         |
| `options.sensitiveKeys`  | `string[]`             | Claves que nunca deben persistirse (admite notación de puntos)              |
| `options.debounceMs`     | `number`               | Intervalo de debounce para escrituras en ms (por defecto: `100`)            |
| `options.throttleMs`     | `number`               | Intervalo alternativo de throttle para escrituras en ms                     |
| `options.loadOnlyMode`   | `boolean`              | Solo cargar desde el almacenamiento, sin guardar cambios                    |
| `options.onError`        | `Function`             | Manejador de errores de almacenamiento o análisis                           |

**Devuelve:** Función de limpieza para detener la persistencia

**Ejemplo:**

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Crear un store
const settings = store({
  theme: "light",
  fontSize: 16,
  notifications: true,
});

// Persistencia básica con localStorage
const cleanup = persist(localStorage, settings, {
  key: "app-settings",
});

// Más tarde, detener la persistencia
cleanup();
```

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`)

Helpers ligeros de Web Storage para apps que solo necesitan `localStorage` o `sessionStorage`. Impórtalos desde `jods/persist/local` o `jods/persist/session`. El store va primero. Pasa una clave string o un objeto de opciones. El almacenamiento ausente o bloqueado (incluido SSR) devuelve una baja no-op. Las instantáneas usan `JSON.stringify(store)`, que omite las funciones `computed()`. La carga fusiona objetos anidados e ítems de array para que las propiedades `computed()` en vivo se mantengan, omite `__proto__`, `constructor` y `prototype` en todos los niveles, e ignora JSON corrupto, `null`, primitivos y arrays. `version` se trata como metadatos de persistencia solo cuando se establece `options.version`; de lo contrario, una clave `version` del store se guarda y restaura como cualquier otra propiedad.

**Parámetros:**

| Nombre | Tipo | Descripción |
| --- | --- | --- |
| `store` | `Object` | Store a persistir |
| `key` | `string` | Clave de almacenamiento posicional opcional (por defecto: `"jods"`) |
| `options.key` | `string` | Clave de almacenamiento cuando el segundo argumento es un objeto de opciones |
| `options.debounceMs` | `number` | Intervalo de debounce para escrituras en ms (por defecto: `100`; `0` guarda de inmediato) |
| `options.include` | `string[]` | Claves de primer nivel a persistir |
| `options.exclude` | `string[]` | Claves de primer nivel a omitir |
| `options.version` | `string` o `number` | Versión de esquema almacenada con la instantánea |
| `options.migrate` | `Function` | `(stored) => next` cuando la versión almacenada difiere |
| `options.validate` | `Function` | Solo `jods/persist/local`: `(stored) => boolean` o `{ valid }`. Con `false` o un error no se carga nada |

**Devuelve:** Función de limpieza que cancela la suscripción, limpia cualquier temporizador pendiente y vuelca un guardado pendiente una vez.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = persist(settings, "app-settings");
cleanup();
```

Usa el `jods/persist` completo para adaptadores personalizados, claves multi-store, validación y filtros anidados.

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`)

Helper ligero de IndexedDB con las mismas opciones store-first que `jods/persist/local`. Impórtalo desde `jods/persist/indexeddb`. `persist()` devuelve una `Promise` que se resuelve después de la carga inicial. Haz `await persist(...)` antes de mutar para que termine la carga. `indexedDB` ausente o bloqueado con `SecurityError` (incluido SSR) se resuelve a una baja no-op. Valores por defecto: `key` `"jods"`, `dbName` `"jods"`, `storeName` `"persist"`. El helper abre la base con su versión actual, crea el object store en el primer uso y sube la versión si una base existente no tiene ese store. Las conexiones abiertas se cierran en `versionchange` y se reabren en el siguiente guardado. Una conexión externa abierta que ignore `versionchange` bloquea la actualización hasta que se cierre.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = await persist(settings, "app-settings");
cleanup();
```

#### Uso avanzado

**Persistencia selectiva:**

```js
// Solo persistir propiedades concretas
persist(localStorage, settings, {
  key: "app-settings",
  allowList: ["theme", "fontSize"],
});

// Excluir propiedades sensibles
persist(localStorage, settings, {
  key: "app-settings",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "personalData"],
});

// Dar forma al payload persistido con una función
persist(localStorage, settings, {
  key: "app-settings",
  partial: (state) => ({
    theme: state.theme,
    fontSize: state.fontSize,
  }),
});
```

**Varios stores:**

```js
const userStore = store({ name: "User", preferences: {} });
const appStore = store({ theme: "dark" });

// Persistir varios stores bajo una misma clave
persist(localStorage, [userStore, appStore], {
  key: "app-state",
});
```

**Versionado y migraciones:**

```js
persist(localStorage, settings, {
  key: "app-settings",
  version: 2, // Versión actual del esquema
  migrate: (oldState) => {
    // Leer la versión anterior desde oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        // Transformar el estado para la versión 2
        theme: oldState.theme || "system",
        fontSize: oldState.textSize || 16, // propiedad renombrada
      };
    }
    return oldState;
  },
});
```

**Almacenamiento asíncrono:**

```js
const asyncStorage = {
  getItem: async (key) => {
    const value = await fetchFromAPI(key);
    return value;
  },
  setItem: async (key, value) => {
    await saveToAPI(key, value);
  },
  removeItem: async (key) => {
    await deleteFromAPI(key);
  },
};

// Persistencia con almacenamiento asíncrono
persist(asyncStorage, settings, {
  key: "remote-settings",
});
```

#### Funciones auxiliares

**`getPersisted(storage, key?)`**

Obtiene datos persistidos sin afectar a ningún store. `key` tiene como valor por defecto `"jods"`.

```js
import { getPersisted } from "jods/persist";

// Obtener datos persistidos
const savedSettings = getPersisted(localStorage, "app-settings");
console.log(savedSettings); // { theme: "dark", fontSize: 16 }
```

**`clearPersisted(storage, key)`**

Borra los datos persistidos de una clave concreta.

```js
import { clearPersisted } from "jods/persist";

// Borrar datos persistidos
clearPersisted(localStorage, "app-settings");
```

**`isPersisted(store)`**

Comprueba si un store se está persistiendo en este momento.

```js
import { isPersisted } from "jods/persist";

// Comprobar si el store está persistido
if (isPersisted(settings)) {
  console.log("Los ajustes se están persistiendo");
}
```

**`isPersistAvailable()`**

Comprueba si la persistencia está disponible en el entorno actual.

```js
import { isPersistAvailable } from "jods/persist";

// Comprobar si la persistencia está disponible
if (isPersistAvailable()) {
  // Es seguro usar persistencia
}
```

Para más detalles sobre opciones y patrones de persistencia, consulta la página [Persistencia de estado](/state-persistence).

### 📡 `stream(source, store, options?)` (`jods/stream`)

Transmisión unidireccional de eventos hacia un store mutando el proxy directamente. **No es solo WebSocket**: también `EventSource`, `BroadcastChannel`, `ReadableStream` / NDJSON (`fromLineStream`), `AsyncIterable` y fuentes de callback. Impórtalo desde la entrada independiente `jods/stream`.

```js
import { store } from "jods";
import { stream, fromLineStream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// Ejemplo HTTP NDJSON
const events = store({ events: [] });
const res = await fetch("/api/events");
if (res.body) {
  stream(fromLineStream(res.body), events, { into: "events" });
}
```

Usa `into: "messages"` (push/asignación), `into: (event, store) => { ... }`, un manejador de aplicación como tercer argumento, u omite `into` para hacer un merge superficial. Consulta la página [Streaming](/streaming) para fuentes, opciones y auxiliares.

### 🧱 `JodsElement` (`jods/element`)

Clase base opcional para Web Components. Llama a `build(root)` una vez en la primera conexión, hace auto-seguimiento de las lecturas de stores de jods en `render()`, cancela la suscripción al desconectar y agrupa los rerenders en una sola microtarea. Las declaraciones explícitas `store` / `stores` siguen admitidas. Opcionales: `static shadow`, `static props` e hidratación opt-in `static hydrate`. Impórtalo desde la entrada independiente `jods/element`.

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  // static shadow = true; // shadow root abierto opcional
  // static hydrate = true; // conservar DOM estático / SSR hasta la primera actualización
  build(root) {
    const btn = document.createElement("button");
    btn.textContent = "+";
    btn.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(btn, this.b);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

Prefiere `XCounter.define("x-counter")` después del cuerpo de la clase (cero riesgo de orden). `define("x-counter", XCounter)` también funciona. Dentro del cuerpo de la clase, coloca `static { this.define("x-counter"); }` **debajo** de `static props` y `static shadow`. En desarrollo (`process.env.NODE_ENV !== "production"`) se advierte si ese orden se invierte. Las formas estáticas devuelven el constructor de la subclase.

| Miembro | Rol |
| --- | --- |
| `store` / `stores` | Suscripciones explícitas opcionales. `render()` ya hace auto-seguimiento de las lecturas de stores de jods. |
| `static shadow` | `true` → `{ mode: "open" }`, o un `ShadowRootInit`. Reutiliza un `shadowRoot` abierto de Shadow DOM declarativo existente. |
| `static hydrate` | Opt-in (`true`). En la primera conexión, conserva el Light DOM o el DSD abierto existente hasta la primera actualización cuando el root ya tiene un hijo y la conexión está limpia. Por defecto `false`. |
| `static props` | Objeto plano de valores por defecto. Los primitivos se convierten en campos de instancia y atributos observados en kebab-case. Los objetos permanecen solo en JS. |
| `observedAttributes` | Se deriva de las claves primitivas de `static props` salvo que la subclase lo sobrescriba |
| `root` | Shadow root cuando hay shadow, o el host en caso contrario. TypeScript lo tipa como `ShadowRoot \| this`. |
| `build(root)` | Configuración única del DOM (nunca al reconectar). TypeScript tipa `root` como `ShadowRoot \| HTMLElement`. Las sobrescrituras existentes pueden seguir usando `ParentNode`, `HTMLElement` o `ShadowRoot`. |
| `render()` | Parchea desde el store **en vivo**, devuelve `html\`...\`` u otro valor `Symbol.for("jods.render")`, o devuelve un `Node` / `Node[]` para montarlo con `replaceChildren`. `undefined` conserva un pintado imperativo. `null` / `false` vacían `this.root` (try/catch + tope de 8 giros) |
| `update()` | Programa un rerender agrupado; llámalo desde los setters de propiedades |
| `attributeChangedCallback` | Sincroniza `static props` desde los atributos y luego llama a `update()` |
| `signal` | `AbortSignal` acotado a la conexión. Se crea de forma perezosa en la primera lectura mientras está conectado, se aborta al desconectar y se reemplaza por una señal nueva al reconectar. Léelo en `onconnect()` o en un manejador de eventos. Una lectura antes de conectar, dentro de `build()` o después de desconectar devuelve una señal ya abortada y avisa en desarrollo. Una clave `signal` en `static props` lo reemplaza, pero TypeScript ya no permite que una subclase declare un miembro con ese nombre. |
| `onconnect` / `ondisconnect` | Recursos externos (escuchas de window, temporizadores). Un `onconnect()` solo de listeners mantiene un skip de hidratación; escrituras a store, props o atributos dentro confirman. Prefiere `this.signal` para listeners y `fetch()` para que se aborten al desconectar. |
| `static define(tag)` | Prefiere después del cuerpo de la clase. Registra la etiqueta de la subclase y devuelve el constructor. No hace nada si la etiqueta ya está registrada o si falta `customElements` (seguro para HMR / SSR). Para `static { this.define(tag); }`, colócalo debajo de `static props` y `static shadow`; en desarrollo se advierte si se invierte. |
| `define(name, Class)` | `customElements.define` que no hace nada si ya está registrado |

En desarrollo también se advierte cuando existe un `shadowRoot` abierto sin `static shadow = true` (`render()` en Light DOM mientras el Shadow DOM declarativo lo oculta). Producción elimina esa advertencia. Comportamiento completo de hidratación: [Hidratación static-first](/guides/web-components-reference#static-hydrate).

Ejemplo de `static props`:

```js
// badge-card.ts
class XBadge extends JodsElement {
  static props = { count: 0, items: [], onSelect: () => {}, label: "" };
}
```

Los atributos booleanos usan la presencia HTML. Un valor por defecto `true` sigue pasando a `false` cuando falta el atributo. Las props no se reflejan en los atributos por defecto. Los valores por defecto de arrays y objetos se comparten por referencia. Prefiere `this.items = [...this.items, x]` frente a `this.items.push(x)`. Para colecciones mutables, usa `store()` y léelo en `render()` para que el auto-seguimiento vuelva a pintar:

```js
state = store({ items: [] });
```

En desarrollo, los valores por defecto de objetos planos y arrays se congelan en profundidad con un aviso. La exportación `development` carga esa build.

Consulta [Usar jods con Web Components](/guides/web-components).

### 🧷 `h` (`jods/h`)

Pequeño auxiliar de hyperscript. Impórtalo desde `jods/h`. Solo elementos HTML.

```js
import { h } from "jods/h";

const btn = h("button", { onclick: () => counter.count++, type: "button" }, "+");
const sel = h(
  "select",
  { ".value": "b" },
  h("option", { value: "a" }, "A"),
  h("option", { value: "b" }, "B")
);
```

`h(tag, props?, ...children)`: pasa `null` como props cuando solo tienes hijos. Las etiquetas HTML conocidas infieren su tipo de elemento (`h("button")` es `HTMLButtonElement`). Los custom elements declarados en `HTMLElementTagNameMap` infieren esa clase. Otras etiquetas string devuelven `HTMLElement`. `on*` + función → listener (nombres en minúsculas: `onclick`, no `onClick`); `.prop` se aplica después de los hijos; el resto de claves son atributos, incluido `style` solo como cadena. Omite hijos `null` / `undefined` / `false` / `true`. No pases cadenas no confiables a `onclick` ni a `.innerHTML`. `JodsElement.render()` puede devolver el `Node` creado (o un `Node[]`); el elemento lo monta en `this.root`.

### 📄 `html` / `render` (`jods/html`)

Markup con plantillas etiquetadas y actualizaciones in situ. Impórtalo desde `jods/html`. `JodsElement.render()` puede devolver un resultado de `html\`...\``. El elemento lo monta en `this.root`.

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

### `reconcileList` (`jods/list`)

Auxiliar opcional de listas con clave. Impórtalo desde `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

`parent` debe contener solo filas de la lista. `render` recibe el nodo anterior de esa clave y debe devolver un nodo `Element` o `Text` que conservar. No devuelvas un `DocumentFragment` (se vacía en la siguiente pasada) ni un `HtmlResult` (lanza un `TypeError`). Reordenar, insertar y borrar reutiliza nodos (`===`) para que el foco y el estado de los inputs se mantengan. Las claves ausentes o duplicadas omiten ese ítem. Consulta la [guía de Web Components](/guides/web-components#lists-and-inputs) para un TodoList completo.

### 🔄 `sync` (`jods/sync`)

La sincronización de stores entre pestañas y clientes vive en la entrada separada `jods/sync`. Consulta la [referencia de API de Sync](/sync/api-reference).

### 🧪 Helpers Zod (`jods/zod`)

Helpers de esquema `j` / `jod` para stores. Dependencia peer: `zod`. Consulta [Integración con Zod](/zod-integration).

### 🧭 React Router (`jods/react-router`)

`defineStore` y `useJods` para flujos loader/action de React Router. Consulta [React Router](/react-router) y la [referencia de API de React Router](/react-router/api-reference).

## 🔎 Avisos en desarrollo {#development-hints}

Desde la versión 4.6, `jods` y `jods/element` avisan en la consola cuando una llamada no haría nada ni diría nada. Cada aviso nombra la llamada correcta y aparece una sola vez.

| Llamada | Aviso |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Pasa un objeto con claves: `store({ items: [...] })` |
| `s.tags.add(x)` en un `Map`, `Set` o `Date` de un store que algo muestra | Usa un objeto o un array normal, o asigna una copia |
| `s.total = 3` en un `computed()` | El error dice que cambies los valores que lee |
| `json(s)` o `json({ total })` en `render()`, y el elemento no ve un cambio | Lee `s.count` o `total()` |
| `onUpdate(s.items, ...)` | Pasa el store completo |
| `render()` que devuelve una lista de plantillas o HTML como texto, o que es `async` | Qué devolver en su lugar |
| `${total}` en una plantilla, que muestra el código de la función | `${total()}` |
| Un botón en un formulario sin `@submit` que recarga la página | `type="button"`, o `@submit` |

Las versiones publicadas no incluyen nada de esto. Vite (`vite dev`) y webpack (`mode: "development"`) cargan los avisos por sí solos. En Node, usa `node -C development app.js`. Sin bundler, importa `dist/index.dev.js` y `dist/element.dev.js`.

## 🔌 Integración con frameworks

### ⚛️ React

**`useJods(store)`**

Hook de React para suscribirse a un store de jods. Las escrituras anidadas conservan la misma identidad de array u objeto, de modo que un hijo `React.memo` que compara `state.items` por referencia puede omitir una actualización tras una mutación in situ como `push`.

**Parámetros:**

| Nombre  | Tipo     | Descripción                              |
| ------- | -------- | ---------------------------------------- |
| `store` | `Object` | Un store de jods creado con `store()`    |

**Devuelve:** El estado actual del store, actualizado de forma reactiva

**Ejemplo:**

```jsx
import { useJods } from "jods/react";
import { store } from "jods";

// Crear un store
const counter = store({ count: 0 });

function Counter() {
  // Enganchar el store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

Hook de React para persistir un store en almacenamiento.

**Parámetros:**

| Nombre    | Tipo                   | Descripción                                                    |
| --------- | ---------------------- | -------------------------------------------------------------- |
| `storage` | `Storage`              | Mecanismo de almacenamiento (localStorage, sessionStorage o personalizado) |
| `store`   | `Object` or `Object[]` | Un store o un array de stores a persistir                      |
| `options` | `Object`               | Las mismas opciones que la función `persist()`                 |

**Ejemplo:**

```jsx
import { useJods, usePersist } from "jods/react";
import { store } from "jods";

// Crear un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Usar el store
  const state = useJods(settings);

  // Persistir con localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### ⚡️ Preact

jods se desarrolla y prueba contra Preact 11. El rango opcional de peer sigue siendo `preact >= 10`.

**`useJods(store)`**

Hook de Preact para suscribirse a un store de jods.

**Parámetros:**

| Nombre  | Tipo     | Descripción                              |
| ------- | -------- | ---------------------------------------- |
| `store` | `Object` | Un store de jods creado con `store()`    |

**Devuelve:** El estado actual del store, actualizado de forma reactiva

**Ejemplo:**

```jsx
import { useJods } from "jods/preact";
import { store } from "jods";

// Crear un store
const counter = store({ count: 0 });

function Counter() {
  // Enganchar el store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

Hook de Preact para persistir un store en almacenamiento.

**Parámetros:**

| Nombre    | Tipo                   | Descripción                                                    |
| --------- | ---------------------- | -------------------------------------------------------------- |
| `storage` | `Storage`              | Mecanismo de almacenamiento (localStorage, sessionStorage o personalizado) |
| `store`   | `Object` or `Object[]` | Un store o un array de stores a persistir                      |
| `options` | `Object`               | Las mismas opciones que la función `persist()`                 |

**Ejemplo:**

```jsx
import { useJods, usePersist } from "jods/preact";
import { store } from "jods";

// Crear un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Usar el store
  const state = useJods(settings);

  // Persistir con localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### 💿 Remix

jods proporciona una integración de primer nivel con Remix 💿, sustituyendo los loaders y actions tradicionales por stores reactivos.

**`defineStore(options)`**

Crea un store reactivo con handlers y loaders del lado del servidor.

**Parámetros:**

| Nombre             | Tipo        | Descripción                                                      |
| ------------------ | ----------- | ---------------------------------------------------------------- |
| `options`          | `Object`    | Opciones de configuración del store                              |
| `options.name`     | `string`    | Nombre único del store (obligatorio)                             |
| `options.schema`   | `ZodSchema` | Esquema Zod para validación de tipos                             |
| `options.defaults` | `Object`    | Valores por defecto de las propiedades del store                 |
| `options.handlers` | `Object`    | Funciones handler que procesan envíos de formularios             |
| `options.loader`   | `Function`  | Función asíncrona que carga datos del servidor, similar a los loaders de Remix |

**Ejemplo:**

```jsx
// Definir un store con handlers del lado del servidor
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  loader: async () => {
    // Cargar datos de usuario desde la base de datos
    return { name: "Pip Hazel", email: "pip.hazel@acorn.cache" };
  },
  handlers: {
    async updateProfile({ current, form }) {
      // Procesar el envío del formulario
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
});

// En tu componente
import { useJodsStore, useJodsForm } from "jods/remix";

function ProfileComponent() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <Form>
      <input name="name" defaultValue={userData.name} />
      <button type="submit">Update</button>
    </Form>
  );
}
```

**`createCookieStorage(options)`**

Crea un adaptador de almacenamiento de persistencia usando cookies de Remix para persistencia del lado del servidor.

**Parámetros:**

| Nombre           | Tipo     | Descripción                                      |
| ---------------- | -------- | ------------------------------------------------ |
| `options`        | `Object` | Opciones de configuración de la cookie           |
| `options.cookie` | `Object` | Opciones de cookie de Remix (name, secrets, etc.) |

**Ejemplo:**

```jsx
import { createCookieStorage } from "jods/remix";
import { json, redirect } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";
import { store } from "jods";
import { useEffect } from "react";
import { useJods, usePersist } from "jods/react";

// Crear un adaptador de almacenamiento basado en cookies
const cookieStorage = createCookieStorage({
  cookie: {
    name: "app_settings",
    secrets: ["your-secret-key"],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 semana
  },
});

// Ajustes por defecto. Todas las peticiones comparten este store: nunca escribas en él datos de un usuario
const settingsStore = store({
  theme: "light",
  fontSize: "medium",
});

// Loader del lado del servidor (se ejecuta en cada petición)
export async function loader({ request }) {
  // Cargar datos persistidos desde la cookie
  const persistedData = await cookieStorage.getItem("user-settings");

  // Crear una copia nueva para esta petición
  const settings = { ...settingsStore };

  if (persistedData) {
    try {
      const parsedData = JSON.parse(persistedData);
      // Actualizar los ajustes con los datos de la cookie
      Object.assign(settings, parsedData);
    } catch (e) {
      console.error("No se pudieron analizar los datos persistidos", e);
    }
  }

  // Devolver los ajustes al cliente para la hidratación
  return json({ settings });
}

// Action del lado del servidor (se ejecuta en envíos de formularios)
export async function action({ request }) {
  const formData = await request.formData();
  const theme = formData.get("theme");
  const fontSize = formData.get("fontSize");

  // Crear la respuesta
  const response = redirect("/settings");
  const headers = new Headers(response.headers);

  // Guardar en la cookie con las cabeceras adecuadas
  await cookieStorage.setItem(
    "user-settings",
    JSON.stringify({
      theme,
      fontSize,
    }),
    { headers }
  );

  // Devolver la respuesta con las cabeceras de cookie
  return new Response(null, {
    status: response.status,
    headers,
  });
}

// Componente del lado del cliente
export default function SettingsPage() {
  const { settings } = useLoaderData();

  // Crear el store del cliente
  const clientStore = store({
    theme: "light",
    fontSize: "medium",
  });

  // Primero hidratar desde los datos del servidor
  useEffect(() => {
    Object.assign(clientStore, settings);
  }, [settings]);

  // Luego configurar persistencia del lado del cliente (almacenamiento del navegador)
  usePersist(typeof window !== "undefined" ? localStorage : null, clientStore, {
    key: "user-settings",
  });

  // Usar el store en la UI
  const state = useJods(clientStore);

  return (
    <div>
      <h1>Settings</h1>
      <Form method="post">
        <label>
          Theme:
          <select name="theme" defaultValue={state.theme}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>

        <label>
          Font Size:
          <select name="fontSize" defaultValue={state.fontSize}>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <button type="submit">Save</button>
      </Form>
    </div>
  );
}
```

Este ejemplo demuestra:

1. Crear un adaptador de almacenamiento de cookies para persistencia del lado del servidor
2. Cargar ajustes desde cookies en el loader
3. Guardar ajustes en cookies en el action con el manejo adecuado de cabeceras
4. Hidratar el store del cliente con datos del servidor
5. Configurar persistencia del lado del cliente con `usePersist`
6. Usar el store en un componente React con `useJods`

Para documentación exhaustiva sobre la integración con Remix, consulta la [guía de integración de Remix](/remix) 💿.

### Store

Crea un store reactivo que se puede mutar directamente.

```js
import { store } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
});

// Acceso y mutación directa de propiedades
console.log(user.firstName); // "Pip"
user.firstName = "Dewey";
```

#### Detalles de implementación

El store usa una implementación basada en señales para una reactividad de grano fino:

- Cada propiedad del store está respaldada por una señal (par de lectura/escritura)
- Los suscriptores solo se vuelven a ejecutar cuando cambian las propiedades a las que acceden realmente
- Las dependencias de propiedades se rastrean automáticamente cuando se ejecutan los suscriptores
- Las actualizaciones solo notifican a los suscriptores que dependen de las propiedades modificadas
- Añadir propiedades nuevas de forma dinámica está totalmente soportado

#### Comportamiento de suscripción

```js
// Suscribirse a los cambios del store
const unsubscribe = store.subscribe(() => {
  // Esta función se ejecuta de inmediato al suscribirse, y de nuevo en
  // cada notificación, para rastrear qué propiedades estás accediendo ahora
  console.log("Recuento actual:", store.count);

  // Luego se ejecutará de nuevo solo cuando cambien esas propiedades rastreadas
});

// Más tarde, dejar de recibir actualizaciones
unsubscribe();
```

La función `subscribe` de forma automática:

1. Rastrea qué propiedades se acceden durante la función del suscriptor
2. Solo notifica a tu suscriptor cuando cambian esas propiedades concretas
3. Vuelve a rastrear las dependencias cada vez que se ejecuta tu función (para dependencias dinámicas)
4. Trata a los suscriptores que no acceden a ninguna propiedad como suscriptores globales (notificados ante cualquier cambio, incluidas escrituras anidadas in situ)
5. Trata a un suscriptor como lector de instantáneas cuando su lista de parámetros tiene un parámetro con nombre, incluido un parámetro desestructurado, un parámetro rest o un valor por defecto. Los lectores de instantáneas reciben un objeto de estado plano seguro para structuredClone, incluso tras escrituras anidadas como `push` y asignación por índice. El texto en el cuerpo de la función no cuenta como intención de instantánea.

Todos los suscriptores se ejecutan en cada escritura, y el primer error se lanza después, al código que hizo el cambio.

Al llamar a `unsubscribe()`:

1. El suscriptor se elimina de inmediato de todos los mapas internos de rastreo
2. Todas las suscripciones a nivel de señal se limpian correctamente
3. El suscriptor no se volverá a llamar nunca por ningún cambio de estado
4. Se eliminan todas las referencias, evitando fugas de memoria

Para más detalles sobre el sistema de reactividad, consulta la página [Reactividad de grano fino](/fine-grained-reactivity).

#### API

```ts
function store<T extends Record<string, any>>(
  initialState: T
): StoreData<T> & Store<StoreData<T>>;

interface Store<T> {
  getState(): T;
  setState(partial: Partial<T>): {
    changedKeys: Set<string>;
    prevState: T;
    currentState: T;
  } | null;
  subscribe(
    subscriber: (state: T, prevState: T) => void,
    options?: { skipInitialCall?: boolean }
  ): () => void;
}
```

`StoreData<T>` desenvuelve las claves `computed()` a sus tipos de retorno (las claves computed requeridas son de solo lectura) y se exporta desde `jods`.

#### Métodos

| Método                         | Descripción                                                                 |
| ------------------------------ | --------------------------------------------------------------------------- |
| `getState()`                   | Devuelve el objeto de estado actual. Las escrituras anidadas conservan la misma identidad de array u objeto en el store, `getState()` y las lecturas de `computed()` de esa clave. |
| `setState(partial)`            | Aplica una actualización parcial. Solo claves propias. Las claves `computed()` de solo lectura se omiten; las builds de desarrollo advierten cuando `setState` apunta a una de esas claves. |
| `subscribe(fn, options?)`      | Se suscribe a los cambios de estado con rastreo automático de dependencias  |
