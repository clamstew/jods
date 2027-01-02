# 💾 Persistencia del estado

> `persist()` conserva un store después de recargar. Carga lo que se guardó, y luego guarda después de cada cambio. Nunca llamas a "guardar".

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");

settings.theme = "dark"; // sigue en dark tras recargar
```

## ¿Cuál necesito? {#which-one}

Empieza con `jods/persist/local`. Usa el `jods/persist` completo para lo que solo él puede hacer.

| | `jods/persist/local` | `jods/persist/session` | `jods/persist/indexeddb` | `jods/persist` |
| --- | --- | --- | --- | --- |
| Guarda en | `localStorage` | `sessionStorage`, hasta que se cierra la pestaña | IndexedDB, para más datos | Cualquier almacenamiento, también [tu servidor](https://jods.run/es/storage-adapters.md) |
| Llamada | `persist(store, "key")` | `persist(store, "key")` | `await persist(store, "key")` | `persist(localStorage, store, { key })` |
| Objetos guardados | [se mezclan con tu valor inicial](#merge) | se mezclan | se mezclan | reemplazan tu valor inicial |
| Dos pestañas | [conservan los cambios de la otra](#two-tabs-with-jodspersistlocal) | cada una tiene sus datos | gana el último guardado | gana el último guardado |
| Elegir qué se guarda | `include`, `exclude`: claves de primer nivel | igual | igual | también claves anidadas, o tu propia función |
| `version`, `migrate` | sí | sí | sí | sí |
| `validate` | sí | no | no | sí |
| `onError` | sí | desde la 4.9 | desde la 4.9 | sí |
| `onSave` | sí | sí | sí | sí |
| Varios stores en una clave | no | no | no | sí |

**Cuidado con el orden:** las pequeñas reciben primero el store. La completa recibe primero el almacenamiento. Mira [cuánto añade cada una a tu app](https://jods.run/es/bundle-size.md#adds).

## Qué se guarda {#what-is-saved}

- **Los valores se guardan como JSON.** Un `Date` vuelve como texto, `NaN` como `null`, y un `Map` o `Set` como `{}`.
- **Los valores `computed()` no se guardan.** Se vuelven a calcular.
- **Una clave borrada o `undefined` no se guarda,** así que tras recargar vuelve a tener su valor inicial. Usa `null` para "nada".
- **Los cambios se guardan juntos,** tras 100 ms sin cambios. Con `debounceMs` eliges otro tiempo.
- **Cuando la página se cierra o se oculta,** un cambio pendiente se guarda enseguida. Eso solo es seguro con `localStorage` y `sessionStorage`. `jods/persist/indexeddb` también copia un cambio en espera a `sessionStorage` en `pagehide`, para que la página siguiente de la misma pestaña pueda recuperarlo si IndexedDB no terminó. Esa copia se descarta si otra pestaña guardó algo desde entonces. Cerrar la pestaña sigue dependiendo de que IndexedDB termine a tiempo.
- **Tras el botón Atrás,** el navegador puede mostrar una página tal como la dejaste, con sus valores antiguos. Desde la 4.9.1, esa página toma entonces cada clave de primer nivel que otra página guardó mientras tanto, y no toca las demás. Desde la 6.2.8, `jods/persist/session`, `jods/persist/indexeddb` y el `jods/persist` completo miran otra vez 200 ms después, así que un Atrás en unos 100 ms tras un cambio sigue viendo lo que guardó la página siguiente. En `jods/persist/session` un cambio que no se guardó antes de salir de la página se guarda primero, y todavía puede sustituir lo que guardó la página siguiente. Un cambio escrito durante esos 200 ms espera a esa mirada, y luego se guarda. Desde la 6.3.1, salir de la página durante esos 200 ms mira primero, y luego guarda. Un cambio posterior de la misma clave se queda. Parar y luego borrar el almacenamiento no vuelve a escribir los datos. Un guardado después de parar todavía llega, salvo que se haya borrado una clave que estaba guardada. `jods/persist/indexeddb` y el `jods/persist` completo también esperan con un cambio escrito durante esos 200 ms. `jods/persist/local` sigue a las otras páginas todo el tiempo.
- **Las claves `__proto__`, `constructor` y `prototype`** se saltan al cargar.
- **Las claves symbol no se guardan,** tampoco una clave llamada como `Symbol(jods.neverPersist)`.
- **No guardes contraseñas ni tokens.** Cualquier script de la página puede leerlos.

## Los objetos guardados se mezclan con tu valor inicial {#merge}

Así cargan los datos las tres versiones pequeñas:

```js
const map = store({ position: { x: 1, y: 1 } });

// Guardado antes: { "position": { "y": -1 } }
persist(map, "map");
map.position; // { x: 1, y: -1 }
```

Va bien para los ajustes nuevos: tienen su valor inicial también para quien ya tenía datos. Pero si alguien **borra una clave dentro de un objeto** y tu valor inicial tiene esa clave, vuelve al recargar. Empieza con ese objeto vacío, o usa una lista. Las listas nunca se mezclan: la guardada reemplaza a la tuya.

El `jods/persist` completo reemplaza todo el objeto, así que aquí `position` sería `{ y: -1 }`. En ambos casos, una clave de primer nivel que no se guardó conserva su valor inicial.

## Opciones de las versiones pequeñas {#lean-local-and-session-helpers}

```js
persist(settings, "app-settings", {
  exclude: ["draft"],
  version: 2,
  migrate: old => ({ ...old, fontSize: old.textSize ?? 16 }),
});
```

| Opción | Qué hace |
| --- | --- |
| `key` | El nombre en el almacenamiento, si solo das opciones. También puedes pasarlo como segundo argumento. Por defecto `"jods"` |
| `include`, `exclude` | Claves de primer nivel que se guardan, o que se dejan fuera |
| `version`, `migrate` | `migrate(old)` se ejecuta cuando la versión guardada es otra, y devuelve los datos nuevos. Sin él, el store empieza de cero |
| `debounceMs` | Cuánto esperar antes de guardar. 100 por defecto, 0 guarda enseguida |
| `validate` | Solo en `jods/persist/local`: mira más abajo |
| `onError` | `(error) => void`. Falló un guardado, por ejemplo porque el almacenamiento está lleno, o `migrate` lanzó un error. Ver [Cuando algo falla](#error-handling) |
| `onSave` | `() => void`. Un guardado funcionó. Úsalo para quitar un aviso que mostró `onError`. Escribe en otro store: `onSave: () => (settings.savedAt = Date.now())` en el store que se guarda guardaría para siempre |
| `dbName`, `storeName` | Solo en `jods/persist/indexeddb`. Por defecto `"jods"` y `"persist"` |

`persist()` devuelve una función que guarda un cambio pendiente y después se detiene. Llámala cuando desaparezca un elemento o una vista que creó su propio store. Si no, el store se queda en memoria: unos 2 a 3 kB si es pequeño con `jods/persist/local`, unos 8 kB con `jods/persist/session` o `jods/persist/indexeddb`. La versión completa, `jods/persist`, no lo retiene. Si el navegador bloquea el almacenamiento, `persist()` no hace nada y tu app funciona como siempre.

### Revisa lo que se guardó {#validate-local}

Los datos guardados pueden ser más antiguos que tu app, o estar dañados. Entonces una lista puede ser de pronto un texto, y `render()` falla. Con `validate`, `jods/persist/local` carga solo lo que tu app puede usar:

```js
persist(todos, "todos", {
  validate: data => Array.isArray(data.items),
});
```

Si devuelve `false` o lanza un error, no se carga nada y el store conserva sus propios valores. El siguiente guardado copia los datos anteriores a `<key>.backup`, o a `<key>.backup2` si ya hay una copia. Con zod: `validate: data => Schema.safeParse(data).success`.

- **Campos nuevos:** hazlos opcionales en la revisión, o añádelos en `migrate`. Si no, se rechazan todos los datos anteriores
- **La revisión recibe el JSON guardado.** Ahí una fecha es texto, y `version` también está incluida
- **Solo mira los datos.** No los cambies en `validate`, y tampoco el store
- **La copia necesita espacio.** Si no cabe en el almacenamiento, tampoco se guardan los cambios nuevos

### Dos pestañas con `jods/persist/local` {#two-tabs-with-jodspersistlocal}

Cuando dos pestañas usan la misma clave de almacenamiento, `jods/persist/local` conserva los cambios de ambas:

- Lo que solo cambió la otra pestaña, esta lo toma después de que la otra guarde. Lo que se borró allí también se borra aquí.
- Lo que cambió esta pestaña se queda y se guarda. El texto que aún no se ha guardado no se reemplaza.
- Desde la 4.9, esto también funciona dentro de una misma lista o un mismo objeto: en una pestaña alguien escribe en un elemento, y la otra añade, cambia o quita otro. jods compara los elementos por su lugar en la lista. Antes de la 4.9, solo funcionaba con claves de primer nivel distintas.
- Si ambas pestañas cambiaron el mismo lugar antes de que una viera el guardado de la otra, gana el último guardado para toda la clave de primer nivel. Pasa cuando ambas cambian un mismo elemento, cuando ambas añaden uno, y cuando una añade, quita o mueve un elemento que está antes del que cambia la otra. También pasa cuando ambas crean un elemento con el mismo `id` nuevo: si no, una lista podría tener dos elementos con un mismo `id`.
- El navegador no bloquea `localStorage`. Si dos pestañas guardan con cerca de un milisegundo de diferencia, por ejemplo desde el mismo temporizador, uno de los dos guardados se puede perder, incluso con claves distintas. Cuando una pestaña se cierra o se recarga con un cambio sin guardar, puede pasar con hasta unos 15 milisegundos de diferencia. Una lista muy grande necesita más tiempo: con 10.000 elementos, puede pasar con hasta unos cientos de milisegundos de diferencia.

Las claves que `include` o `exclude` deja fuera no se comparten. Una pestaña no toma datos guardados con otra `version`. Desde la 4.6, copia esos datos a `<key>.backup` antes de su propio próximo guardado, o a `<key>.backup2` si ya hay una copia. Si otra pestaña vacía el almacenamiento, esta conserva sus valores y los guarda todos de nuevo en su próximo cambio.

Antes de usarlo en una app que la gente abre en dos pestañas:

- Usa los mismos `include` y `exclude` en todas las pestañas, u otra clave. Una clave que una pestaña deja fuera se quita del almacenamiento cuando esa pestaña guarda, y después de la otra pestaña.
- Deja fuera lo que pertenece a una sola pestaña, como el elemento abierto o un indicador de ocupado: ponlo en `exclude` o en otro store. Si no, sigue a la otra pestaña.
- No guardes un valor que sale de otros, como un total. Dos pestañas pueden cambiar elementos distintos, y entonces el total guardado corresponde solo a una de ellas. Hazlo un `computed()`: no se guarda, se calcula de nuevo.
- No cuentes para obtener un `id`, como en `id: s.nextId++`: dos pestañas pueden crear entonces dos elementos con el mismo `id`. En una misma clave de primer nivel, casi siempre se pierde uno de los dos. En dos claves de primer nivel, se quedan los dos. Usa `crypto.randomUUID()`.
- Cada clave de un objeto es un lugar propio. De dos valores que van juntos, como `from` y `to`, puede venir uno de cada pestaña: compruébalos donde los uses. Un elemento de una lista nunca se mezcla.
- No dejes que cada pestaña insista en su propio valor para una clave. Las pestañas se responderían sin fin.
- Puedes usar `jods/persist/local` con `jods/sync` en el mismo store. Mientras `sync()` está activo, `persist/local` sigue escribiendo en `localStorage` pero ignora los valores que guardaron otras pestañas, tanto en los eventos de storage como al guardar, así que el servidor es el único camino entre pestañas. El `jods/persist` completo nunca toma de otras pestañas: `persist(localStorage, store, { key })`.
- Una pestaña que aún usa jods 4.1 o anterior sobrescribe todo el valor hasta que se cierra o se recarga. Entonces se quitan las claves que solo tiene tu versión nueva, también de una pestaña nueva abierta, así que un código como `state.settings.font` puede lanzar un error allí.

## IndexedDB {#lean-indexeddb-helper}

Aquí la carga tarda un momento, así que espérala antes de cambiar el store:

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
await persist(notes, "notes", { dbName: "my-app", storeName: "state" });
```

jods crea la base de datos y el object store si faltan. Si tu propio código tiene abierta la misma base, cierra esa conexión en su evento `versionchange`, o la actualización se queda esperando.

## El `jods/persist` completo {#basic-usage}

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", fontSize: 16, draft: "" });

persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ denyList: ["draft"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

El primer argumento puede ser `localStorage`, `sessionStorage` o un [adaptador de almacenamiento](https://jods.run/es/storage-adapters.md). Cuando el almacenamiento es asíncrono, `persist()` devuelve una promesa: usa `await` antes de cambiar el store.

### Opciones {#configuration-options}

| Opción | Qué hace |
| --- | --- |
| `key` | El nombre en el almacenamiento. Por defecto es `"jods"`, así que ponlo |
| `filter` | `filter({ denyList, allowList, sensitiveKeys, persistenceFilter })` de `jods/persist/filter`. Sin él, esas opciones antiguas lanzan un error, y también un store marcado con `NEVER_PERSIST` |
| `partial` | `(state) => part`: guarda lo que devuelve |
| `version`, `migrate` | `migrate(old)` se ejecuta cuando la versión guardada es otra. Léela en `old.version` |
| `validate` | `(state) => boolean` o `{ valid, message }`. Con `false` no se carga nada |
| `debounceMs` | Guarda cuando no hubo cambios durante este tiempo. 100 por defecto |
| `throttleMs` | Guarda con este intervalo, también mientras siguen llegando cambios |
| `loadOnlyMode` | Carga, pero nunca guarda |
| `onError` | `(error, operation) => void`, con `"load"` o `"save"` |
| `onSave` | `() => void`. Un guardado funcionó |
| `serialize`, `deserialize` | Tu propio formato en vez de JSON |

### Elegir claves anidadas {#selective-persistence}

Importa `filter` desde `jods/persist/filter` cuando algunas claves no deben ir al almacenamiento. `allowList`, `denyList` y `sensitiveKeys` también aceptan rutas:

```js
import { filter } from "jods/persist/filter";

persist(localStorage, userStore, {
  key: "user",
  filter: filter({
    allowList: ["name", "settings.theme"],
    sensitiveKeys: ["token"],
  }),
});
```

- `"token"` en `sensitiveKeys` o `denyList` coincide con esa clave a cualquier profundidad.
- `"user.token"` coincide con una sola ruta. En un array, `"users.token"` y `"users.*.token"` significan el token de cada elemento. `*` representa un nivel: un índice de array o cualquier clave de objeto. No puedes elegir un solo elemento.
- `allowList: ["user"]` conserva todo lo que hay en `user`. `allowList: ["user.name"]` conserva solo el nombre.
- `persistenceFilter` se ejecuta para cada clave, también dentro de los elementos de un array. `path` no incluye los índices. Si tu filtro enumera lo que se conserva, mira primero `path[0]`, o se perderá el contenido de los elementos.
- Un store marcado con `NEVER_PERSIST` también necesita `filter`. Sin él, `persist()` lanza un error y no guarda nada.

### Cambiar la forma de tus datos {#versioning-and-migrations}

Sube `version` y convierte los datos antiguos paso a paso:

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3,
  migrate: old => {
    const from = Number(old.version ?? 1); // no hay ninguna si guardaste sin versión
    const next = { ...old };
    if (from < 2) next.theme ??= "light";
    if (from < 3) next.preferences = { fontSize: next.fontSize };
    return next;
  },
});
```

### Comprobar con un esquema {#data-validation}

```js
import { j } from "jods/zod";

const Settings = j.object({
  theme: j.enum(["light", "dark"]),
  fontSize: j.number().min(8).max(32),
});

persist(localStorage, settings, {
  key: "app-settings",
  validate: state => Settings.safeParse(state).success,
});
```

### Varios stores en una clave {#multiple-stores}

```js
persist(localStorage, [userProfile, appSettings], { key: "app-data" });
```

Los stores no pueden compartir una clave de primer nivel. Si los dos tienen `name`, por ejemplo, solo se guarda el `name` del último store. En el store donde esa clave es nueva, ponle otro nombre. Si tu app ya está publicada con las dos, cambia el nombre en el primer store, porque el valor guardado es el del último. O llama a `persist()` una vez para cada store, con su propia `key`: entonces no se carga lo que se guardó con la clave anterior.

### Mirar, borrar y preguntar {#helper-functions}

```js
import { clearPersisted, getPersisted, isPersisted } from "jods/persist";

getPersisted(localStorage, "app-state"); // los datos guardados
clearPersisted(localStorage, "app-state"); // los borra, y también sus copias
isPersisted(settings); // ¿se está guardando este store?
```

Para cerrar la sesión de alguien, llama primero a la función que devolvió cada `persist()` de esa clave y después a `clearPersisted()`. En ese orden no se vuelve a escribir nada.

## Cuando algo falla {#error-handling}

- **Los datos que no se pueden cargar se conservan.** Si están cortados, o falla `migrate` o `validate`, se quedan en el almacenamiento. El primer cambio de la app los copia a `<key>.backup` antes de guardar. La primera copia nunca se reemplaza. Desde la 6.2, una posterior va a `<key>.backup2`, que guarda la más reciente. Las versiones pequeñas hacen lo mismo, solo `jods/persist/session` guarda únicamente la primera. En ellas, una `version` nueva sin `migrate` empieza de cero y no hace copia.
- **Si falla un guardado,** por ejemplo porque el almacenamiento está lleno, tu app sigue funcionando y el siguiente cambio lo intenta otra vez. La versión completa llama a `onError(error, "save")` y las pequeñas llaman a `onError(error)`: `jods/persist/local` desde la 4.8, `jods/persist/session` y `jods/persist/indexeddb` desde la 4.9. Sin `onError`, el primer error va a la consola. La versión completa, `session` e `indexeddb` hacen lo mismo cuando falla la carga. Si el navegador bloquea el almacenamiento, las versiones pequeñas no hacen ni dicen nada.
- **Si un guardado funciona,** se llama a `onSave()`. Úsalo con `onError` para que un texto como "No guardado" pueda irse: `persist(todos, "todos", { onError: () => (page.warning = "No guardado"), onSave: () => (page.warning = "") })`, con `page` como un store que no se guarda. Si `onSave` lanza, el guardado sigue contando como hecho: el error va a la consola, y no se llama a `onError`.
- **Si el almacenamiento no se puede leer,** por ejemplo porque un servidor está caído, `jods/persist` no guarda nada hasta que una lectura funcione. Un store que ya leyó esta clave sigue guardando.
- **No se escribe nada hasta que la app cambia el store,** o hasta que un filtro o `migrate` cambia lo que se cargó.

**Los cambios que haces mientras se cargan datos asíncronos** se vuelven a poner encima. Un objeto se mezcla clave por clave, y los elementos añadidos al final de una lista van detrás de los guardados. Cualquier otro cambio en una lista guardada se pierde. Por eso, no pongas un texto como "Cargando…" en un store que se guarda: primero `await persist()`.

Solo hay un guardado a la vez. Después de 30 segundos, el siguiente ya no lo espera. Da un `timeout` a `createAPIStorage`, para que un guardado tardío no sobrescriba datos más nuevos.

## Con deshacer

Llama primero a `persist()` y después a `history()`, y usa `await` con un almacenamiento asíncrono. Si no, la carga cuenta como un cambio, y deshacer puede volver a los valores iniciales vacíos.

## Mantener iguales las pestañas abiertas

`jods/persist/local` ya lo hace. Con el `jods/persist` completo, llama también a `syncWithBroadcastChannel(store, "my-channel")` de [`jods/sync`](https://jods.run/es/sync/framework-integration.md).

## React y Preact {#framework-integration}

Llama a `persist()` junto al store, fuera de tus componentes. No necesita ningún hook:

```js
// settings.js
import { store } from "jods";
import { persist } from "jods/persist/local";

export const settings = store({ theme: "light" });
persist(settings, "settings");
```

`usePersist` de `jods/react` o `jods/preact` hace lo mismo que el `jods/persist` completo, después del primer render, y te avisa cuando termina:

```jsx
import { useJods, usePersist } from "jods/react";
import { settings } from "./settings";

function App() {
  const { theme } = useJods(settings);
  const { isLoading, error } = usePersist(localStorage, settings, {
    key: "settings",
  });
  if (isLoading) return <p>Cargando…</p>;
  return (
    <button onClick={() => settings.theme = "dark"}>
      {error ? "Sin guardar" : theme}
    </button>
  );
}
```

Usa uno de los dos, no ambos. Llama a `usePersist` en un componente que se quede en la página. Los cambios que se hacen después de quitarlo no se guardan, y cuando vuelve, carga encima los datos anteriores.

## En un servidor {#server-side-rendering-ssr}

Guardar es cosa del navegador. En un servidor, las versiones pequeñas no hacen nada, y `usePersist` espera hasta que la página se ejecuta en el navegador. Allí no hay almacenamiento de un navegador, tampoco en Node 25, que tiene un `localStorage` propio. Así que escribe:

```jsx
usePersist(typeof window === "undefined" ? null : localStorage, settings, {
  key: "settings",
});
```

El servidor genera la página con tus valores iniciales, y los guardados aparecen un momento después. Con `usePersist`, `isLoading` es `true` en el servidor y en el primer render del navegador (React y Preact), así que `if (isLoading)` hidrata sin desajuste. Si quieres que el HTML del servidor muestre tus valores iniciales en lugar de la línea de carga, omite `if (isLoading)`. Con `persist()` junto al store, el primer render del navegador puede no coincidir con el servidor, y React avisa de un problema de hidratación (hydration): usa ahí `usePersist`. Una fecha o un número aleatorio en el primer render da el mismo aviso.

**Nunca pongas los datos de un visitante en un store creado en un módulo del servidor.** Todos los visitantes comparten ese store. [En React Router y Remix](https://jods.run/es/guides/remix-react-router.md#server)
