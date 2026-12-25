# Actualizar a la versión 4

> Qué cambiar al pasar una aplicación a jods 4

```bash
npm install jods@4
```

La versión 4 es la primera que recomendamos para producción. Si usas `store()`, `computed()`, `onUpdate()` y `json()`, probablemente no tengas que cambiar nada.

**¿Usabas `sync` con `sensitiveKeys`, `allowPaths` o `validateSchema`?** Antes de la versión 4 se ignoraban, así que es posible que se enviaran claves privadas. Si había una contraseña o un token en ese store, cámbialo. [Detalles](https://github.com/clamstew/jods/issues/340)

## Dentro de la versión 4 {#within-4}

Estos cambios pequeños pueden afectar a código que ya tienes:

| Desde | Qué ha cambiado |
| --- | --- |
| 4.1 | `render()` recibe el elemento como argumento. Si el tuyo tiene un parámetro opcional propio, como `render(force = false)`, lee ese valor desde `this`. |
| 4.3 | `@submit` en `jods/html` ya no recarga la página, salvo que el formulario tenga un `action` o un `method`. Para volver a recargar, escribe `action=""`. |
| 4.4 | `static styles` es ahora el CSS del shadow root. Si el tuyo significa otra cosa, cámbiale el nombre. |
| 4.6 | En `jods/history`, `undo()`, `redo()`, `canUndo` y `canRedo` sustituyen a `back()`, `forward()`, `canBack` y `canForward`. Los nombres antiguos funcionan hasta la versión 5. |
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
| 4.10 | `createCookieStorage` de `jods/remix` y `jods/react-router` guarda cada clave por separado, y la cookie empieza ahora por `jods-keys:`. Las cookies antiguas se siguen leyendo. Lee con la misma clave con la que escribes. Tu propio código que lea la cookie, y los servidores que sigan en la 4.9, no entienden la forma nueva. |

**Mejor en la 4.9, sin cambiar nada:**

- Con `jods/persist/local`, dos pestañas pueden cambiar elementos distintos de una misma lista, y los dos cambios se quedan. Todavía se puede perder un cambio si las dos cambian el mismo elemento o añaden uno, si una añade, quita o mueve un elemento delante del que cambia la otra, o si las dos guardan en el mismo momento. [Detalles](https://jods.run/es/state-persistence.md#two-tabs-with-jodspersistlocal)
- En desarrollo, `persist(storage, [a, b], { key })` avisa cuando dos de sus stores tienen [la misma clave](https://jods.run/es/state-persistence.md#multiple-stores) con valores distintos. Solo se guarda uno de los dos.
- El paquete tiene 41 archivos de tipos en vez de 263. Los tipos son los mismos.
- Desde la 4.9.1, una página que se vuelve a mostrar tras el botón Atrás toma lo que guardó la página siguiente, también con `jods/persist/session`, `jods/persist/indexeddb` y el `jods/persist` completo, [pero no en todos los casos](https://jods.run/es/state-persistence.md#what-is-saved). `batch()` es más rápido, y también cada escritura posterior al primer `batch()`.

## Desde la versión 3 {#from-version-3}

Busca lo que usas:

| Usas | Qué ha cambiado |
| --- | --- |
| `persist` | No se guarda nada hasta que la aplicación cambia el store. La primera carga ya no escribe los valores por defecto. |
| `persist` con almacenamiento asíncrono | Lo que la aplicación escribe durante la carga se combina con el valor guardado. Si muestras valores provisionales, haz antes `await persist()`. |
| `persist` con `allowList`, `denyList`, `sensitiveKeys` o `persistenceFilter` | También se aplican dentro de los arrays. Un filtro que enumera las claves que conserva debe comprobar también `path`. |
| `createAPIStorage`, `createEncryptedStorage`, `createFallbackStorage` | Una lectura que falla lanza un error y ya no devuelve `null`. `persist()` pasa el error a `onError`. |
| `jods/remix` o `jods/react-router` | En el servidor, cada petición tiene su propio estado. Allí, y en las pruebas sin DOM, `getState()`, `setState()` y `store.store` lanzan un error. Usa lo que devuelve el loader o la action. |
| Una `action` en `jods/remix` o `jods/react-router` | Lo que asigna desaparece en la siguiente petición. Guárdalo en el handler y devuélvelo desde el `loader`. |
| Una ruta que añade datos al resultado de un loader | Conserva el resultado completo: `{ ...(await user.loader(args)), posts }`. Si solo tomas algunos stores, la página muestra los valores por defecto. |
| `j` o `jod` desde `jods/remix` o `jods/react-router` | Impórtalos desde `jods/zod`. |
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
